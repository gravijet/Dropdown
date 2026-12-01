// Swallows every key except the exit combo (Ctrl+Alt+Shift+E) while a full-screen scene runs,
// and keeps the scene window in the foreground. Exits when stdin closes, so it dies with Dropdown.
// The taskbar is hidden meanwhile (its previews would pop up over the scene) and shown again on exit.
// stdin commands: "focus <hwnd>" sets the window to hold in front. Argument "restore": only show the taskbar.
using System;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Text;
using System.Threading;

static class KeyBlock {
  delegate IntPtr HookProc(int code, IntPtr wParam, IntPtr lParam);

  [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int id, HookProc fn, IntPtr mod, uint thread);
  [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr wParam, IntPtr lParam);
  [DllImport("user32.dll")] static extern int GetMessage(out MSG msg, IntPtr hwnd, uint min, uint max);
  [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hwnd);
  [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
  [DllImport("kernel32.dll")] static extern IntPtr GetModuleHandle(string name);
  [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd, int cmd);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr param);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr hwnd, StringBuilder name, int max);
  delegate bool EnumProc(IntPtr hwnd, IntPtr param);

  [StructLayout(LayoutKind.Sequential)] struct MSG { public IntPtr hwnd; public uint message; public IntPtr wParam, lParam; public uint time; public int x, y; }
  [StructLayout(LayoutKind.Sequential)] struct KBD { public uint vk, scan, flags, time; public UIntPtr extra; }

  const int WH_KEYBOARD_LL = 13;
  static readonly UIntPtr OWN = new UIntPtr(0x44524F50); // marks our own synthetic Alt tap
  static readonly HookProc proc = Hook; // keep a reference so the GC does not collect the callback
  static IntPtr hook = IntPtr.Zero;
  static IntPtr target = IntPtr.Zero;
  static volatile bool ending = false;

  static bool Allowed(uint vk) {
    switch (vk) {
      case 0x10: case 0xA0: case 0xA1: // Shift
      case 0x11: case 0xA2: case 0xA3: // Ctrl
      case 0x12: case 0xA4: case 0xA5: // Alt
      case 0x45:                       // E
        return true;
    }
    return false;
  }

  static IntPtr Hook(int code, IntPtr wParam, IntPtr lParam) {
    if (code >= 0) {
      KBD k = (KBD)Marshal.PtrToStructure(lParam, typeof(KBD));
      if (k.extra != OWN && !Allowed(k.vk)) return new IntPtr(1);
    }
    return CallNextHookEx(hook, code, wParam, lParam);
  }

  static List<IntPtr> Taskbars() {
    var found = new List<IntPtr>();
    EnumWindows(delegate (IntPtr h, IntPtr p) {
      var name = new StringBuilder(64);
      GetClassName(h, name, 64);
      string c = name.ToString();
      if (c == "Shell_TrayWnd" || c == "Shell_SecondaryTrayWnd") found.Add(h);
      return true;
    }, IntPtr.Zero);
    return found;
  }

  static void ShowTaskbars(bool show) {
    foreach (IntPtr h in Taskbars()) if (IsWindowVisible(h) != show) ShowWindow(h, show ? 5 : 0);
  }

  static void Reader() {
    string line;
    while ((line = Console.In.ReadLine()) != null) {
      if (line.StartsWith("focus ")) {
        long h;
        if (long.TryParse(line.Substring(6), out h)) target = new IntPtr(h);
      }
    }
    ending = true;
    ShowTaskbars(true);
    Environment.Exit(0);
  }

  static void Keeper() {
    while (true) {
      Thread.Sleep(250);
      if (ending) return;
      ShowTaskbars(false);
      IntPtr t = target;
      if (t == IntPtr.Zero || !IsWindow(t) || GetForegroundWindow() == t) continue;
      // Windows only hands the foreground to the process that sent the last input: tap Alt first.
      keybd_event(0x12, 0, 0, OWN);
      keybd_event(0x12, 0, 2, OWN);
      SetForegroundWindow(t);
    }
  }

  static void Main(string[] args) {
    if (args.Length > 0 && args[0] == "restore") { ShowTaskbars(true); return; }
    ShowTaskbars(false);
    hook = SetWindowsHookEx(WH_KEYBOARD_LL, proc, GetModuleHandle(null), 0);
    new Thread(Reader) { IsBackground = true }.Start();
    new Thread(Keeper) { IsBackground = true }.Start();
    MSG msg;
    while (GetMessage(out msg, IntPtr.Zero, 0, 0) > 0) { }
  }
}
