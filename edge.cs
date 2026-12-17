using System;
using System.Runtime.InteropServices;
class Edge {
    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr handle, out uint pid);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr handle, int key, out Rect bounds, int size);

    static void Main(string[] args) {
        var handle = GetForegroundWindow();
        uint pid;
        GetWindowThreadProcessId(handle, out pid);
        if (handle == IntPtr.Zero || pid.ToString() == args[0]) return;
        Rect r;
        if (DwmGetWindowAttribute(handle, 9, out r, Marshal.SizeOf(typeof(Rect))) == 0)
            Console.WriteLine("{0} {1} {2}", r.Left, r.Top, r.Right);
    }
}
