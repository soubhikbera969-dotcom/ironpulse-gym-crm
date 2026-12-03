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
                    while (length < request.Length)
                    {
                        int read = network.Read(request, length, request.Length - length);
                        if (read <= 0) break;
                        length += read;
                        if (Encoding.ASCII.GetString(request, 0, length).Contains("\r\n\r\n")) break;
                    }
                    if (length == 0) return;

                    string head = Encoding.UTF8.GetString(request, 0, length);
                    string requestLine = head.Split(new[] { "\r\n" }, StringSplitOptions.None)[0];
                    string[] parts = requestLine.Split(' ');
                    if (parts.Length < 2)
                    {
                        WriteResponse(network, 400, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Bad request"), false);
                        return;
                    }

                    string method = parts[0].ToUpperInvariant();
                    if (method != "GET" && method != "HEAD")
                    {
                        WriteResponse(network, 405, "text/plain; charset=utf-8",
                            Encoding.UTF8.GetBytes("Method not allowed"), false);
                        return;
                    }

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
            string reason;
            switch (code)
            {
                case 200: reason = "OK"; break;
                case 400: reason = "Bad Request"; break;
                case 403: reason = "Forbidden"; break;
                case 404: reason = "Not Found"; break;
                case 405: reason = "Method Not Allowed"; break;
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
