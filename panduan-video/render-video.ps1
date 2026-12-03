param([string]$Root='D:\Projek\Voltstore\panduan-video')
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference='Stop'
$content=Get-Content -LiteralPath (Join-Path $Root 'isi-panduan.json') -Raw | ConvertFrom-Json
$colors=@{bg='#F0F6F3';ink='#153E34';muted='#547067';green='#09664E';mint='#D5EFE3';gold='#F6CE75';white='#FFFFFF';line='#DCE6DF'}
function Brush([string]$hex){New-Object System.Drawing.SolidBrush([System.Drawing.ColorTranslator]::FromHtml($hex))}
function Rect($g,$hex,$x,$y,$w,$h){$b=Brush $hex;$g.FillRectangle($b,$x,$y,$w,$h);$b.Dispose()}
function Label($g,[string]$text,[float]$size,$hex,[float]$x,[float]$y,[float]$w,[float]$h,[bool]$bold=$false){
 $style=if($bold){[System.Drawing.FontStyle]::Bold}else{[System.Drawing.FontStyle]::Regular};$font=New-Object System.Drawing.Font('Segoe UI',$size,$style,[System.Drawing.GraphicsUnit]::Pixel);$b=Brush $hex;$fmt=New-Object System.Drawing.StringFormat;$fmt.Trimming=[System.Drawing.StringTrimming]::Word
 $box=New-Object System.Drawing.RectangleF($x,$y,$w,$h);$measure=$g.MeasureString($text,$font,[int]$w,$fmt)
 if($measure.Height -gt $h+3){throw "Teks melampaui kotak: $text ($($measure.Height) > $h)"}
 $g.DrawString($text,$font,$b,$box,$fmt);$font.Dispose();$b.Dispose();$fmt.Dispose()
}
function Stamp([double]$s){$ts=[TimeSpan]::FromSeconds($s);return ('{0:00}:{1:00}:{2:00},{3:000}' -f [int][math]::Floor($ts.TotalHours),$ts.Minutes,$ts.Seconds,$ts.Milliseconds)}
$manifest=@()
foreach($role in @('employee','owner')){
 $label=if($role -eq 'employee'){'PEGAWAI'}else{'OWNER'};$name=if($role -eq 'employee'){'Panduan-Pegawai'}else{'Panduan-Owner'}
 $dir=Join-Path $Root $role;New-Item -ItemType Directory -Force -Path $dir | Out-Null
 $scenes=$content.$role;$playlist=New-Object System.Collections.Generic.List[string];$chapters=New-Object System.Collections.Generic.List[string];$subtitles=New-Object System.Collections.Generic.List[string];$transcript=New-Object System.Collections.Generic.List[string];$time=0.0;$serial=0
 $chapters.Add("VOLTSTORE - PANDUAN $label`nVideo ilustrasi berteks, tanpa narasi suara. Bukan rekaman layar situs. Semua angka adalah contoh.`nGunakan layar penuh/mendatar; jeda jika perlu membaca lebih lama.`n")
 for($i=0;$i -lt $scenes.Count;$i++){
  $s=$scenes[$i];$chapters.Add(('{0:mm\:ss}  {1:00}. {2}' -f [TimeSpan]::FromSeconds($time),($i+1),$s.title));$transcript.Add("`n$($i+1). $($s.title)`nLokasi: $($s.path)")
  foreach($t in $s.steps){$transcript.Add('- '+$t)};$transcript.Add('Catatan: '+$s.tip)
  for($stage=0;$stage -lt 3;$stage++){
   $bmp=New-Object System.Drawing.Bitmap(1600,900);$g=[System.Drawing.Graphics]::FromImage($bmp);$g.SmoothingMode='AntiAlias';$g.TextRenderingHint='AntiAliasGridFit';$g.Clear([System.Drawing.ColorTranslator]::FromHtml($colors.bg))
   Rect $g $colors.green 0 0 1600 12
   Label $g 'VOLTSTORE' 25 $colors.green 65 38 280 45 $true
   Label $g "PANDUAN $label  /  $($i+1) DARI $($scenes.Count)" 21 $colors.muted 1000 43 530 40 $true
   Label $g $s.title 43 $colors.ink 65 94 1470 65 $true
   Label $g $s.path 24 $colors.muted 65 163 1470 45
   Rect $g $colors.white 65 230 450 490
   Label $g 'URUTAN LANGKAH' 18 $colors.muted 95 254 390 34 $true
   for($j=0;$j -lt 3;$j++){
    $active=$j -eq $stage;$fill=if($active){$colors.green}else{$colors.mint};$fg=if($active){$colors.white}else{$colors.ink};$y=312+$j*115
    Rect $g $fill 95 $y 390 94
    Label $g ([string]($j+1)) 30 $fg 112 ($y+25) 40 52 $true
    Label $g $s.buttons[$j] 24 $fg 160 ($y+13) 303 76 $true
   }
   Label $g 'Ilustrasi alur / bukan screenshot' 18 $colors.muted 95 670 390 32
   for($j=0;$j -lt 3;$j++){
    $y=230+$j*164;$active=$j -eq $stage
    Rect $g $(if($active){$colors.white}else{$colors.bg}) 555 $y 980 152
    Rect $g $(if($active){$colors.gold}else{$colors.line}) 555 $y 7 152
    Label $g ('0'+($j+1)) 25 $colors.green 582 ($y+20) 60 50 $true
    Label $g $s.steps[$j] 27 $colors.ink 652 ($y+16) 853 130
   }
   Rect $g $colors.mint 65 753 1470 92
   Label $g $s.tip 24 $colors.ink 90 768 1420 65
   Label $g 'Panduan teks / Jeda untuk membaca / Versi 1 Desember 2026' 18 $colors.muted 65 862 1450 28
   $file=Join-Path $dir ('scene-{0:00}-{1}.png' -f $i,$stage);$bmp.Save($file,[System.Drawing.Imaging.ImageFormat]::Png);$g.Dispose();$bmp.Dispose()
   $words=($s.steps[$stage] -split '\s+').Count;$duration=[math]::Max(8,[math]::Ceiling($words*0.43+2))
   $playlist.Add("file '"+$file.Replace('\','/')+"'");$playlist.Add("duration $duration")
   $serial++;$subtitles.Add("$serial`n$(Stamp $time) --> $(Stamp ($time+$duration))`n$($s.title)`n$($s.steps[$stage])`n");$time+=$duration
  }
 }
 $playlist.Add("file '"+$file.Replace('\','/')+"'");$list=Join-Path $dir 'frames.txt';[IO.File]::WriteAllLines($list,$playlist)
 [IO.File]::WriteAllLines((Join-Path $Root "$name-bab.txt"),$chapters);[IO.File]::WriteAllLines((Join-Path $Root "$name-teks.txt"),$transcript);[IO.File]::WriteAllLines((Join-Path $Root "$name.srt"),$subtitles)
 $out=Join-Path $Root "$name.mp4";$log=Join-Path $dir 'encode.log'
 & ffmpeg -hide_banner -loglevel error -nostats -y -f concat -safe 0 -i $list -vf 'fps=12,format=yuv420p,fade=t=in:st=0:d=0.5' -t $time -c:v libx264 -preset veryfast -crf 24 -movflags +faststart -an $out 2> $log
 if($LASTEXITCODE -ne 0){throw "Encoding gagal: $log"}
 $manifest+=@{role=$label;file=$out;seconds=$time;chapters=$scenes.Count}
 Write-Output "$label selesai: $time detik; $($scenes.Count) bab"
}
$manifest | ConvertTo-Json | Set-Content -Encoding utf8 (Join-Path $Root 'hasil-video.json')
