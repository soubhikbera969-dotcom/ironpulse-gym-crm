using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Reflection;
using System.Text;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("IronPulse Gym CRM")]
[assembly: AssemblyDescription("Gym operations CRM - memberships, check-ins, equipment, facility, maintenance, classes and billing.")]
[assembly: AssemblyProduct("IronPulse Gym CRM")]
[assembly: AssemblyCompany("IronPulse")]
[assembly: AssemblyVersion("1.0.0.0")]
[assembly: AssemblyFileVersion("1.0.0.0")]

namespace IronPulse
{
    internal static class Program
    {
        private const int DefaultPort = 5173;
        private const int MaxPort = 5199;

        private static readonly Dictionary<string, byte[]> Assets =
            new Dictionary<string, byte[]>(StringComparer.OrdinalIgnoreCase);

        private static TcpListener listener;
        private static NotifyIcon tray;
        private static int port;

        [STAThread]
        private static void Main()
        {
            bool createdNew;
            using (var mutex = new Mutex(true, @"Local\IronPulseGymCRM", out createdNew))
            {
                if (!createdNew)
                {
                    if (!NoBrowserRequested()) OpenExistingInstance();
                    return;
                }

                try
                {
                    LoadAssets();
                    port = Bind();
                    SavePort(port);
                    StartServer();
                    CreateTray();
                    if (!NoBrowserRequested()) OpenBrowser();
                    Application.Run();
                }
                catch (Exception ex)
                {
                    MessageBox.Show("IronPulse could not start.\n\n" + ex.Message,
                        "IronPulse Gym CRM", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
                finally
                {
                    Shutdown();
                }
            }
        }

        /* ---------------- embedded assets ---------------- */

        private static void LoadAssets()
        {
            using (Stream stream = Assembly.GetExecutingAssembly()
                .GetManifestResourceStream("IronPulseAssets.bin"))
            {
                if (stream == null) throw new InvalidOperationException("Application assets are missing.");
                using (var reader = new BinaryReader(stream, Encoding.UTF8))
                {
                    int count = reader.ReadInt32();
                    for (int i = 0; i < count; i++)
                    {
                        int nameLength = reader.ReadInt32();
                        int dataLength = reader.ReadInt32();
                        string name = Encoding.UTF8.GetString(reader.ReadBytes(nameLength));
                        Assets[name] = reader.ReadBytes(dataLength);
                    }
                }
            }
        }

        /* ---------------- server ---------------- */

        private static int Bind()
        {
            for (int candidate = DefaultPort; candidate <= MaxPort; candidate++)
            {
                try
                {
                    listener = new TcpListener(IPAddress.Loopback, candidate);
                    listener.Start(64);
                    return candidate;
                }
                catch (SocketException)
                {
                    // Port in use - try the next one.
                }
            }
            throw new InvalidOperationException(
                "No free port between " + DefaultPort + " and " + MaxPort + ".");
        }

        private static void StartServer()
        {
            var thread = new Thread(AcceptLoop);
            thread.IsBackground = true;
            thread.Start();
        }

        private static void AcceptLoop()
        {
            while (true)
            {
                TcpClient client;
                try
                {
                    client = listener.AcceptTcpClient();
                }
                catch (Exception)
                {
                    return;
                }
                ThreadPool.QueueUserWorkItem(HandleClient, client);
            }
        }

        private static void HandleClient(object state)
        {
            using (var client = (TcpClient)state)
            {
                try
                {
                    client.ReceiveTimeout = 5000;
                    client.SendTimeout = 5000;
                    NetworkStream network = client.GetStream();

                    var request = new byte[16384];
                    int length = 0;
                    int headerEnd = -1;
                    while (length < request.Length)
                    {
                        int read = network.Read(request, length, request.Length - length);
                        if (read <= 0) break;
                        length += read;
                        headerEnd = HeaderEnd(request, length);
                        if (headerEnd >= 0) break;
                    }
                    if (length == 0) return;
                    if (headerEnd < 0)
                    {
                        WriteResponse(network, 400, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Bad request"), false);
                        return;
                    }

                    string head = Encoding.UTF8.GetString(request, 0, headerEnd);
                    string requestLine = head.Split(new[] { "\r\n" }, StringSplitOptions.None)[0];
                    string[] parts = requestLine.Split(' ');
                    if (parts.Length < 2)
                    {
                        WriteResponse(network, 400, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Bad request"), false);
                        return;
                    }

                    string method = parts[0].ToUpperInvariant();

                    string target = parts[1];
                    int query = target.IndexOf('?');
                    if (query >= 0) target = target.Substring(0, query);

                    string path;
                    try
                    {
                        path = Uri.UnescapeDataString(target).Replace('\\', '/');
                    }
                    catch (Exception)
                    {
                        WriteResponse(network, 400, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Bad request"), false);
                        return;
                    }

                    bool isApi = path == "/api/state";
                    bool allowed = method == "GET" || method == "HEAD"
                        || (isApi && (method == "PUT" || method == "POST"));
                    if (!allowed)
                    {
                        WriteResponse(network, 405, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Method not allowed"), false);
                        return;
                    }

                    if (isApi)
                    {
                        if (method == "GET" || method == "HEAD")
                        {
                            ServeDataFile(network, method == "HEAD");
                            return;
                        }

                        int contentLength = ParseContentLength(head);
                        byte[] payload;
                        if (!ReadBody(network, request, length, headerEnd + 4, contentLength, out payload))
                        {
                            WriteResponse(network, 400, "text/plain; charset=utf-8",
                                Encoding.UTF8.GetBytes("Invalid request body"), false);
                            return;
                        }
                        string text = Encoding.UTF8.GetString(payload);
                        string trimmed = text.TrimStart();
                        if (trimmed.Length == 0 || trimmed[0] != '{'
                            || text.IndexOf("\"members\"", StringComparison.Ordinal) < 0)
                        {
                            WriteResponse(network, 400, "application/json; charset=utf-8",
                                Encoding.UTF8.GetBytes("{\"error\":\"invalid state\"}"), false);
                            return;
                        }
                        try
                        {
                            SaveDataFile(text);
                            WriteResponse(network, 204, "application/json; charset=utf-8", new byte[0], false);
                        }
                        catch (Exception)
                        {
                            WriteResponse(network, 500, "application/json; charset=utf-8",
                                Encoding.UTF8.GetBytes("{\"error\":\"could not save\"}"), false);
                        }
                        return;
                    }

                    if (path == "/") path = "/index.html";
                    if (path.Contains(".."))
                    {
                        WriteResponse(network, 403, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Forbidden"), false);
                        return;
                    }

                    byte[] body;
                    string mime;
                    if (!TryGet(path, out body, out mime))
                    {
                        if (path.IndexOf('.') < 0 && TryGet("/index.html", out body, out mime))
                        {
                            // Single-page app route - fall back to the shell.
                        }
                        else
                        {
                            WriteResponse(network, 404, "text/plain; charset=utf-8",
                                Encoding.UTF8.GetBytes("Not found"), false);
                            return;
                        }
                    }

                    WriteResponse(network, 200, mime, body, method == "HEAD");
                }
                catch (Exception)
                {
                    // Client disconnected or timed out - nothing to do.
                }
            }
        }

        private static int HeaderEnd(byte[] buffer, int length)
        {
            for (int i = 3; i < length; i++)
            {
                if (buffer[i - 3] == 13 && buffer[i - 2] == 10 && buffer[i - 1] == 13 && buffer[i] == 10)
                    return i - 3;
            }
            return -1;
        }

        private static int ParseContentLength(string head)
        {
            string[] lines = head.Split(new[] { "\r\n" }, StringSplitOptions.None);
            foreach (string line in lines)
            {
                int colon = line.IndexOf(':');
                if (colon <= 0) continue;
                if (string.Equals(line.Substring(0, colon).Trim(), "Content-Length",
                    StringComparison.OrdinalIgnoreCase))
                {
                    int value;
                    if (int.TryParse(line.Substring(colon + 1).Trim(), out value) && value >= 0) return value;
                }
            }
            return 0;
        }

        private static bool ReadBody(NetworkStream stream, byte[] buffer, int length, int bodyStart,
            int contentLength, out byte[] body)
        {
            body = null;
            if (contentLength < 0 || contentLength > 64 * 1024 * 1024) return false;
            body = new byte[contentLength];
            int have = length - bodyStart;
            if (have > contentLength) have = contentLength;
            if (have > 0) Buffer.BlockCopy(buffer, bodyStart, body, 0, have);
            int offset = have;
            while (offset < contentLength)
            {
                int read = stream.Read(body, offset, contentLength - offset);
                if (read <= 0) return false;
                offset += read;
            }
            return true;
        }

        private static string DataFile()
        {
            string folder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "IronPulseGymCRM");
            Directory.CreateDirectory(folder);
            return Path.Combine(folder, "data.json");
        }

        private static void ServeDataFile(NetworkStream stream, bool headOnly)
        {
            string file = DataFile();
            if (!File.Exists(file))
            {
                WriteResponse(stream, 204, "application/json; charset=utf-8", new byte[0], headOnly);
                return;
            }
            byte[] data = File.ReadAllBytes(file);
            WriteResponse(stream, 200, "application/json; charset=utf-8", data, headOnly);
        }

        private static void SaveDataFile(string text)
        {
            string file = DataFile();
            string temp = file + ".tmp";
            File.WriteAllText(temp, text, new UTF8Encoding(false));
            if (File.Exists(file)) File.Replace(temp, file, null, true);
            else File.Move(temp, file);
        }

        private static bool TryGet(string path, out byte[] body, out string mime)
        {
            if (Assets.TryGetValue(path, out body))
            {
                mime = MimeFor(path);
                return true;
            }
            mime = null;
            return false;
        }

        private static string MimeFor(string path)
        {
            switch (Path.GetExtension(path).ToLowerInvariant())
            {
                case ".html": return "text/html; charset=utf-8";
                case ".css": return "text/css; charset=utf-8";
                case ".js":
                case ".mjs": return "text/javascript; charset=utf-8";
                case ".json": return "application/json; charset=utf-8";
                case ".svg": return "image/svg+xml";
                case ".png": return "image/png";
                case ".jpg":
                case ".jpeg": return "image/jpeg";
                case ".webp": return "image/webp";
                case ".ico": return "image/x-icon";
                case ".woff2": return "font/woff2";
                case ".txt": return "text/plain; charset=utf-8";
                default: return "application/octet-stream";
            }
        }

        private static void WriteResponse(NetworkStream stream, int code, string mime, byte[] body, bool headOnly)
        {
            if (code == 204)
            {
                byte[] emptyResponse = Encoding.ASCII.GetBytes(
                    "HTTP/1.1 204 No Content\r\nConnection: close\r\n\r\n");
                stream.Write(emptyResponse, 0, emptyResponse.Length);
                stream.Flush();
                return;
            }

            string reason;
            switch (code)
            {
                case 200: reason = "OK"; break;
                case 400: reason = "Bad Request"; break;
                case 403: reason = "Forbidden"; break;
                case 404: reason = "Not Found"; break;
                case 405: reason = "Method Not Allowed"; break;
                case 500: reason = "Internal Server Error"; break;
                default: reason = "Error"; break;
            }

            var headers = new StringBuilder();
            headers.Append("HTTP/1.1 ").Append(code).Append(' ').Append(reason).Append("\r\n");
            headers.Append("Content-Type: ").Append(mime).Append("\r\n");
            headers.Append("Content-Length: ").Append(body.Length).Append("\r\n");
            headers.Append("Cache-Control: no-cache\r\n");
            headers.Append("X-Content-Type-Options: nosniff\r\n");
            headers.Append("Connection: close\r\n\r\n");

            byte[] headerBytes = Encoding.ASCII.GetBytes(headers.ToString());
            stream.Write(headerBytes, 0, headerBytes.Length);
            if (!headOnly && body.Length > 0) stream.Write(body, 0, body.Length);
            stream.Flush();
        }

        /* ---------------- shell ---------------- */

        private static void CreateTray()
        {
            Icon icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            tray = new NotifyIcon();
            tray.Icon = icon != null ? icon : SystemIcons.Application;
            tray.Text = "IronPulse Gym CRM";
            tray.Visible = true;
            tray.DoubleClick += delegate { OpenBrowser(); };

            var menu = new ContextMenuStrip();
            menu.Items.Add("Open IronPulse CRM", null, delegate { OpenBrowser(); });
            menu.Items.Add("Server address…", null, delegate
            {
                MessageBox.Show("http://127.0.0.1:" + port,
                    "IronPulse Gym CRM", MessageBoxButtons.OK, MessageBoxIcon.Information);
            });
            menu.Items.Add(new ToolStripSeparator());
            menu.Items.Add("Quit", null, delegate
            {
                tray.Visible = false;
                Application.Exit();
            });
            tray.ContextMenuStrip = menu;
        }

        private static void OpenBrowser()
        {
            try
            {
                Process.Start(new ProcessStartInfo("http://127.0.0.1:" + port + "/")
                {
                    UseShellExecute = true
                });
            }
            catch (Exception)
            {
                MessageBox.Show("Open your browser and go to http://127.0.0.1:" + port + "/",
                    "IronPulse Gym CRM", MessageBoxButtons.OK, MessageBoxIcon.Information);
            }
        }

        private static bool NoBrowserRequested()
        {
            foreach (string arg in Environment.GetCommandLineArgs())
            {
                if (string.Equals(arg, "--no-browser", StringComparison.OrdinalIgnoreCase)) return true;
            }
            return false;
        }

        private static string PortFile()
        {
            string folder = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "IronPulseGymCRM");
            Directory.CreateDirectory(folder);
            return Path.Combine(folder, "port.txt");
        }

        private static void SavePort(int value)
        {
            try { File.WriteAllText(PortFile(), value.ToString()); }
            catch (Exception) { }
        }

        private static void OpenExistingInstance()
        {
            int existing = DefaultPort;
            try
            {
                int parsed;
                if (int.TryParse(File.ReadAllText(PortFile()).Trim(), out parsed)) existing = parsed;
            }
            catch (Exception) { }

            try
            {
                Process.Start(new ProcessStartInfo("http://127.0.0.1:" + existing + "/")
                {
                    UseShellExecute = true
                });
            }
            catch (Exception) { }
        }

        private static void Shutdown()
        {
            try { if (listener != null) listener.Stop(); } catch (Exception) { }
            if (tray != null)
            {
                tray.Visible = false;
                tray.Dispose();
            }
            try { File.Delete(PortFile()); } catch (Exception) { }
        }
    }
}
