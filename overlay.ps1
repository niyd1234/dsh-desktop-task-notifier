# Draws a small, self-contained completion card above the Windows taskbar.
# The host plugin passes a UTF-8 JSON file so this script itself stays ASCII-only
# and Windows PowerShell 5.1 reads the localized text reliably.

param([Parameter(Mandatory = $true)][string]$Payload)

$ErrorActionPreference = 'Stop'

try {
  $data = Get-Content -LiteralPath $Payload -Raw -Encoding UTF8 | ConvertFrom-Json
  Remove-Item -LiteralPath $Payload -Force -ErrorAction SilentlyContinue

  Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase, Microsoft.VisualBasic
  $activationSource = @'
using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;

public static class TntWindowActivator
{
    private delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumWindowsProc callback, IntPtr lParam);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] private static extern int GetWindowText(IntPtr hWnd, StringBuilder text, int count);
    [DllImport("user32.dll")] private static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint processId);
    [DllImport("user32.dll")] private static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr hWnd, int command);
    [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool BringWindowToTop(IntPtr hWnd);
    [DllImport("user32.dll")] private static extern bool AttachThreadInput(uint idAttach, uint idAttachTo, bool attach);
    [DllImport("user32.dll")] private static extern IntPtr GetForegroundWindow();
    [DllImport("kernel32.dll")] private static extern uint GetCurrentThreadId();

    public static bool Activate(string processName, string titleSuffix)
    {
        IntPtr chosen = IntPtr.Zero;
        int best = -1;
        EnumWindows((hWnd, lParam) =>
        {
            int length = GetWindowTextLength(hWnd);
            if (length <= 0) return true;
            StringBuilder buffer = new StringBuilder(length + 1);
            GetWindowText(hWnd, buffer, buffer.Capacity);
            string title = buffer.ToString();
            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);
            string process = "";
            try { process = Process.GetProcessById((int)pid).ProcessName; } catch { }
            bool byProcess = string.Equals(process, processName, StringComparison.OrdinalIgnoreCase);
            bool byTitle = title.EndsWith(titleSuffix, StringComparison.OrdinalIgnoreCase);
            if (!byProcess && !byTitle) return true;
            int score = (byProcess ? 2 : 0) + (byTitle ? 2 : 0) + (IsWindowVisible(hWnd) ? 1 : 0);
            if (score > best) { best = score; chosen = hWnd; }
            return true;
        }, IntPtr.Zero);
        if (chosen == IntPtr.Zero) return false;

        if (IsIconic(chosen) || !IsWindowVisible(chosen)) ShowWindow(chosen, 9);
        else ShowWindow(chosen, 5);

        uint ignored;
        uint foregroundThread = GetWindowThreadProcessId(GetForegroundWindow(), out ignored);
        uint currentThread = GetCurrentThreadId();
        uint targetThread = GetWindowThreadProcessId(chosen, out ignored);
        bool attachedForeground = false;
        bool attachedTarget = false;
        if (foregroundThread != 0 && foregroundThread != currentThread)
            attachedForeground = AttachThreadInput(currentThread, foregroundThread, true);
        if (targetThread != 0 && targetThread != currentThread)
            attachedTarget = AttachThreadInput(currentThread, targetThread, true);
        try
        {
            BringWindowToTop(chosen);
            SetForegroundWindow(chosen);
        }
        finally
        {
            if (attachedTarget) AttachThreadInput(currentThread, targetThread, false);
            if (attachedForeground) AttachThreadInput(currentThread, foregroundThread, false);
        }
        return GetForegroundWindow() == chosen;
    }
}
'@
  $canActivate = $true
  try {
    Add-Type -TypeDefinition $activationSource -ErrorAction Stop
  } catch {
    $canActivate = $false
  }

  $status = [string]$data.status
  $failed = ($status -eq 'failed')
  $attention = ($status -eq 'attention')
  if ($failed) {
    $accentStart = '#FFFF9A8B'
    $accentEnd = '#FFF472B6'
    $accentText = '#FFFFC1CB'
  } elseif ($attention) {
    $accentStart = '#FFFFD36E'
    $accentEnd = '#FFFF9B5E'
    $accentText = '#FFFFE7B0'
  } else {
    $accentStart = '#FF7AB8FF'
    $accentEnd = '#FF62E6D2'
    $accentText = '#FFA6ECE6'
  }

  $xaml = @'
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Width="448" Height="164" WindowStyle="None" AllowsTransparency="True"
        Background="Transparent" ResizeMode="NoResize" ShowInTaskbar="False"
        ShowActivated="False" Topmost="True" WindowStartupLocation="Manual"
        FontFamily="Microsoft YaHei UI, Segoe UI" UseLayoutRounding="True"
        SnapsToDevicePixels="True" Cursor="Hand" Focusable="False">
  <Grid Margin="16">
    <Border x:Name="Card" CornerRadius="19" BorderThickness="1" RenderTransformOrigin="0.5,0.5">
      <Border.Background>
        <LinearGradientBrush StartPoint="0,0" EndPoint="1,1">
          <GradientStop Color="#FA131D35" Offset="0"/>
          <GradientStop Color="#F70B1222" Offset="0.56"/>
          <GradientStop Color="#F9121A30" Offset="1"/>
        </LinearGradientBrush>
      </Border.Background>
      <Border.BorderBrush>#2EFFFFFF</Border.BorderBrush>
      <Border.Effect>
        <DropShadowEffect BlurRadius="26" ShadowDepth="7" Direction="270" Color="#FF020617" Opacity="0.58"/>
      </Border.Effect>
      <Border.RenderTransform>
        <TranslateTransform x:Name="Slide" X="26"/>
      </Border.RenderTransform>

      <Grid Margin="20,15,18,13">
        <Grid.ColumnDefinitions>
          <ColumnDefinition Width="Auto"/>
          <ColumnDefinition Width="*"/>
          <ColumnDefinition Width="Auto"/>
        </Grid.ColumnDefinitions>
        <Grid.RowDefinitions>
          <RowDefinition Height="Auto"/>
          <RowDefinition Height="Auto"/>
          <RowDefinition Height="Auto"/>
          <RowDefinition Height="*"/>
          <RowDefinition Height="Auto"/>
        </Grid.RowDefinitions>

        <Grid Grid.Column="0" Grid.RowSpan="5" Width="48" Height="48" VerticalAlignment="Center" Margin="0,0,15,0">
          <Border x:Name="BadgeGlow" CornerRadius="17" Opacity="0.52">
            <Border.Effect>
              <BlurEffect Radius="17"/>
            </Border.Effect>
          </Border>
          <Border x:Name="Badge" Width="46" Height="46" CornerRadius="15" BorderThickness="1" BorderBrush="#48FFFFFF" HorizontalAlignment="Center" VerticalAlignment="Center">
            <Path x:Name="StatusIcon" Width="22" Height="22" Stroke="#FFFFFFFF" StrokeThickness="3"
                  StrokeStartLineCap="Round" StrokeEndLineCap="Round" StrokeLineJoin="Round"
                  Stretch="Uniform" HorizontalAlignment="Center" VerticalAlignment="Center"/>
          </Border>
        </Grid>

        <TextBlock x:Name="Eyebrow" Grid.Column="1" Grid.Row="0"
                   FontFamily="Segoe UI" FontSize="10" FontWeight="SemiBold"
                   LineHeight="15" Height="15" VerticalAlignment="Center"/>

        <TextBlock x:Name="TitleText" Grid.Column="1" Grid.Row="1" Margin="0,2,0,0"
                   FontSize="17" FontWeight="SemiBold" LineHeight="25" Height="25"
                   Foreground="#FFF6F8FF" TextWrapping="NoWrap" TextTrimming="CharacterEllipsis"/>

        <TextBlock x:Name="MessageText" Grid.Column="1" Grid.Row="2" Margin="0,2,0,0"
                   FontSize="12" LineHeight="18" Height="18"
                   Foreground="#FFA8B6D2" TextWrapping="NoWrap" TextTrimming="CharacterEllipsis"/>

        <Border x:Name="GoButton" Grid.Column="2" Grid.RowSpan="5" Width="34" Height="34"
                CornerRadius="17" BorderThickness="1" VerticalAlignment="Center" Margin="13,0,0,0">
          <Path Data="M 8,0 L 16,8 L 8,16" Width="7" Height="13" Stroke="#FFE9F0FF"
                StrokeThickness="2" StrokeStartLineCap="Round" StrokeEndLineCap="Round"
                StrokeLineJoin="Round" Stretch="Uniform" HorizontalAlignment="Center" VerticalAlignment="Center"/>
        </Border>

        <Border x:Name="ProgressTrack" Grid.Column="1" Grid.ColumnSpan="2" Grid.Row="4"
                Height="2" CornerRadius="1" Margin="0,12,0,0" Background="#29FFFFFF"
                VerticalAlignment="Bottom">
          <Border x:Name="ProgressBar" CornerRadius="1" RenderTransformOrigin="0,0.5">
            <Border.RenderTransform>
              <ScaleTransform x:Name="ProgressScale" ScaleX="1"/>
            </Border.RenderTransform>
          </Border>
        </Border>
      </Grid>
    </Border>
  </Grid>
</Window>
'@

  $window = [System.Windows.Markup.XamlReader]::Parse($xaml)

  $accentStartColor = [System.Windows.Media.ColorConverter]::ConvertFromString($accentStart)
  $accentEndColor = [System.Windows.Media.ColorConverter]::ConvertFromString($accentEnd)
  $accentTextColor = [System.Windows.Media.ColorConverter]::ConvertFromString($accentText)

  $accent = New-Object System.Windows.Media.LinearGradientBrush
  $accent.StartPoint = New-Object System.Windows.Point(0, 0)
  $accent.EndPoint = New-Object System.Windows.Point(1, 1)
  $stop1 = New-Object System.Windows.Media.GradientStop
  $stop1.Color = $accentStartColor
  $stop1.Offset = 0.0
  $stop2 = New-Object System.Windows.Media.GradientStop
  $stop2.Color = $accentEndColor
  $stop2.Offset = 1.0
  $accent.GradientStops.Add($stop1)
  $accent.GradientStops.Add($stop2)

  $window.FindName('Badge').Background = $accent
  $window.FindName('BadgeGlow').Background = $accent
  $window.FindName('ProgressBar').Background = $accent

  $accentTextBrush = New-Object System.Windows.Media.SolidColorBrush($accentTextColor)
  $window.FindName('Eyebrow').Foreground = $accentTextBrush

  $goButton = $window.FindName('GoButton')
  $goButton.Background = New-Object System.Windows.Media.SolidColorBrush([System.Windows.Media.Color]::FromArgb(30, $accentTextColor.R, $accentTextColor.G, $accentTextColor.B))
  $goButton.BorderBrush = New-Object System.Windows.Media.SolidColorBrush([System.Windows.Media.Color]::FromArgb(58, $accentTextColor.R, $accentTextColor.G, $accentTextColor.B))

  $borderBrush = New-Object System.Windows.Media.LinearGradientBrush
  $borderBrush.StartPoint = New-Object System.Windows.Point(0, 0)
  $borderBrush.EndPoint = New-Object System.Windows.Point(1, 1)
  $b1 = New-Object System.Windows.Media.GradientStop
  $b1.Color = [System.Windows.Media.Color]::FromArgb(128, $accentStartColor.R, $accentStartColor.G, $accentStartColor.B)
  $b1.Offset = 0.0
  $b2 = New-Object System.Windows.Media.GradientStop
  $b2.Color = [System.Windows.Media.Color]::FromArgb(40, 255, 255, 255)
  $b2.Offset = 0.55
  $b3 = New-Object System.Windows.Media.GradientStop
  $b3.Color = [System.Windows.Media.Color]::FromArgb(24, 255, 255, 255)
  $b3.Offset = 1.0
  $borderBrush.GradientStops.Add($b1)
  $borderBrush.GradientStops.Add($b2)
  $borderBrush.GradientStops.Add($b3)
  $window.FindName('Card').BorderBrush = $borderBrush

  $window.FindName('Eyebrow').Text = if ([string]::IsNullOrWhiteSpace([string]$data.eyebrow)) { 'DEEPSEEK HARNESS' } else { [string]$data.eyebrow }
  $window.FindName('TitleText').Text = [string]$data.title
  $window.FindName('MessageText').Text = [string]$data.message
  $geometry = if ($failed) {
    'M 11,11 L 25,25 M 25,11 L 11,25'
  } elseif ($attention) {
    'M 13,4 L 18,21 M 19.6,27 L 20,28'
  } else {
    'M 8,18 L 15,25 L 28,11'
  }
  $window.FindName('StatusIcon').Data = [System.Windows.Media.Geometry]::Parse($geometry)

  $durationMs = 9000
  if ($null -ne $data.durationMs) {
    try {
      $requested = [int]$data.durationMs
      if ($requested -ge 2500 -and $requested -le 20000) { $durationMs = $requested }
    } catch { }
  }

  $work = [System.Windows.SystemParameters]::WorkArea
  $stackOffset = 0.0
  if ($null -ne $data.offsetY) {
    try { $stackOffset = [Math]::Max(0.0, [double]$data.offsetY) } catch { }
  }
  $window.Left = $work.Right - $window.Width - 4
  $window.Top = $work.Bottom - $window.Height - 4 - $stackOffset
  $window.Opacity = 0

  $slide = $window.FindName('Slide')
  $progressScale = $window.FindName('ProgressScale')
  $timer = New-Object System.Windows.Threading.DispatcherTimer
  $timer.Interval = [TimeSpan]::FromMilliseconds($durationMs)
  $script:closing = $false

  $timer.Add_Tick({
    if ($script:closing) { return }
    $script:closing = $true
    $timer.Stop()
    $window.Close()
  })

  $window.Add_PreviewMouseLeftButtonUp({
    param($sender, $eventArgs)
    if ($script:closing) { return }
    $script:closing = $true
    $eventArgs.Handled = $true
    $timer.Stop()
    try {
      [Console]::Out.WriteLine('TNT_CLICK ' + [string]$data.id)
      [Console]::Out.Flush()
    } catch { }
    try {
      $activated = $false
      if ($canActivate) {
        try { $activated = [TntWindowActivator]::Activate('DeepSeek Harness', 'DeepSeek Harness') } catch { $activated = $false }
      }
      if (-not $activated) {
        try { [void][Microsoft.VisualBasic.Interaction]::AppActivate('DeepSeek Harness') } catch { }
      }
    } catch { }
    $window.Close()
  })

  $window.Add_Loaded({
    $fadeIn = New-Object System.Windows.Media.Animation.DoubleAnimation
    $fadeIn.From = 0.0
    $fadeIn.To = 1.0
    $fadeIn.Duration = [TimeSpan]::FromMilliseconds(230)
    $window.BeginAnimation([System.Windows.Window]::OpacityProperty, $fadeIn)

    $ease = New-Object System.Windows.Media.Animation.CubicEase
    $ease.EasingMode = [System.Windows.Media.Animation.EasingMode]::EaseOut

    $slideIn = New-Object System.Windows.Media.Animation.DoubleAnimation
    $slideIn.From = 26.0
    $slideIn.To = 0.0
    $slideIn.Duration = [TimeSpan]::FromMilliseconds(440)
    $slideIn.EasingFunction = $ease
    $slide.BeginAnimation([System.Windows.Media.TranslateTransform]::XProperty, $slideIn)

    $countdown = New-Object System.Windows.Media.Animation.DoubleAnimation
    $countdown.From = 1.0
    $countdown.To = 0.0
    $countdown.Duration = [TimeSpan]::FromMilliseconds($durationMs)
    $progressScale.BeginAnimation([System.Windows.Media.ScaleTransform]::ScaleXProperty, $countdown)

    if ($data.sound -eq $true) {
      try {
        if ($failed) {
          [System.Media.SystemSounds]::Exclamation.Play()
        } elseif ($attention) {
          [System.Media.SystemSounds]::Question.Play()
        } else {
          [System.Media.SystemSounds]::Asterisk.Play()
        }
      } catch { }
    }
  })

  $timer.Start()
  [void]$window.ShowDialog()
  $timer.Stop()
  exit 0
} catch {
  try { [Console]::Error.WriteLine('TNT_ERROR ' + $_.Exception.ToString()) } catch { }
  exit 1
}
