#!/usr/bin/perl
# Turns the two policy Word files into VSQC-branded HTML pages (same words),
# which Chrome then prints to PDF (see make.sh).
#   perl make.pl esg  <unzipped docx dir> > esg.html
#   perl make.pl posh <unzipped docx dir> > posh.html
use strict; use warnings;
binmode STDOUT, ':raw';

my ($kind, $dir) = @ARGV;
die "usage: make.pl esg|posh <unzipped docx dir>\n" unless $kind && $dir;
sub slurp { my $f = shift; open my $h, '<:raw', $f or die "$f: $!"; local $/; <$h> }
my $doc = slurp("$dir/word/document.xml");
my $num = -e "$dir/word/numbering.xml" ? slurp("$dir/word/numbering.xml") : '';

# ---------- list formats (numId -> level -> bullet / decimal / upperRoman / lowerLetter) ----------
my (%abs, %fmt);
while ($num =~ /<w:abstractNum [^>]*w:abstractNumId="(\d+)"(.*?)<\/w:abstractNum>/gs) {
  my ($id, $b) = ($1, $2);
  while ($b =~ /<w:lvl w:ilvl="(\d+)"[^>]*>(.*?)<\/w:lvl>/gs) {
    my ($l, $lb) = ($1, $2); my ($f) = $lb =~ /<w:numFmt w:val="([^"]+)"/; $abs{$id}{$l} = $f || 'bullet';
  }
}
while ($num =~ /<w:num w:numId="(\d+)"[^>]*>\s*<w:abstractNumId w:val="(\d+)"/gs) { $fmt{$1} = $abs{$2} }

# ---------- one Word paragraph -> { html, text, num, fmt, allbold, style } ----------
sub para {
  my $p = shift; my %r;
  ($r{style}) = $p =~ /<w:pStyle w:val="([^"]+)"/; $r{style} //= '';
  if ($p =~ /<w:numPr>(.*?)<\/w:numPr>/s) {
    my $np = $1; my ($l) = $np =~ /<w:ilvl w:val="(\d+)"/; my ($n) = $np =~ /<w:numId w:val="(\d+)"/;
    if ($n && $n ne '0') { $l //= 0; $r{num} = $n; $r{fmt} = ($fmt{$n} && $fmt{$n}{$l}) || 'bullet'; }
  }
  my ($h, $all, $any) = ('', 1, 0);
  while ($p =~ /<w:r[ >](.*?)<\/w:r>/gs) {
    my $rr = $1;
    if ($rr =~ /<w:drawing>|<w:pict>/) { $h .= '{{IMG}}'; next; }
    my $b = ($rr =~ /<w:b\/>|<w:b w:val="(?:1|true|on)"\/>/) ? 1 : 0;
    my $t = '';
    while ($rr =~ /<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g) { $t .= defined $1 ? $1 : ' ' }
    next if $t eq '';
    if ($t =~ /\S/) { $any = 1; $all = 0 unless $b; }
    $h .= ($b && $t =~ /\S/) ? "<strong>$t</strong>" : $t;
  }
  $h =~ s{</strong>(\s*)<strong>}{$1}g;
  $h =~ s{<strong>(\s+)}{$1<strong>}g; $h =~ s{(\s+)</strong>}{</strong>$1}g;
  $h =~ s/\s+/ /g; $h =~ s/^ | $//g;
  (my $t = $h) =~ s/<[^>]+>//g; $t =~ s/\{\{IMG\}\}//g; $t =~ s/^\s+|\s+$//g;
  $r{html} = $h; $r{text} = $t; $r{allbold} = $any && $all; $r{img} = $h =~ /\{\{IMG\}\}/ ? 1 : 0;
  return \%r;
}

# ---------- re-join lines that the old PDF->Word conversion broke mid-sentence ----------
sub open_end {   # line does not end a sentence (ignoring closing quotes / brackets)
  my $t = $_[0]{text}; return 0 if $t eq '';
  $t =~ s/(?:&quot;|&apos;|\xe2\x80[\x98\x99\x9c\x9d]|["')\s])+$//;
  return $t !~ /[.:;!?]$/;
}
sub lower_start { $_[0]{text} =~ /^[a-z(]/ }
sub bold_start  { $_[0]{html} =~ /^<strong>/ }
sub join_lines {
  my @out;
  for my $p (@_) {
    next if $p->{text} eq '' && !$p->{img};
    if (@out && !$p->{img} && !$out[-1]{img}) {
      my $q = $out[-1]; my $j = 0;
      if    (!$q->{num} && !$p->{num}) { $j = open_end($q) && !$q->{allbold} && !bold_start($p) }
      elsif ( $q->{num} &&  $p->{num}) { $j = 0 }   # two list items stay two items
      else                             { $j = open_end($q) && !$q->{allbold} && lower_start($p) }
      if ($j) { $q->{html} .= ' ' . $p->{html}; $q->{text} .= ' ' . $p->{text}; $q->{allbold} = 0; next; }
    }
    push @out, { %$p };
  }
  return @out;
}

# ---------- paragraphs -> HTML (lists grouped, signature images) ----------
my %LIST = (bullet => ['ul', ''], decimal => ['ol', 'l-dec'], upperRoman => ['ol', 'l-roman'], lowerLetter => ['ol', 'l-alpha']);
sub flow {
  my @ps = @_; my $o = ''; my $open = '';
  for my $p (@ps) {
    my $key = $p->{num} ? "$p->{num}" : '';
    if ($open ne $key) { $o .= "</$LIST{$open}[0]>" if $open ne '' && $LIST{$open}; $open = ''; }
    if ($p->{num}) {
      my $f = $LIST{$p->{fmt}} || $LIST{bullet};
      if ($open eq '') { $o .= qq{<$f->[0] class="$f->[1]">}; $open = $key; $LIST{$key} = $f; }
      $o .= "<li>$p->{html}</li>";
    } elsif ($p->{img}) {
      (my $rest = $p->{html}) =~ s/\{\{IMG\}\}//g;
      $o .= qq{<p class="sign"><img src="sign-varun-mathur.jpg" alt="Signature">$rest</p>};
    } else {
      $o .= "<p>$p->{html}</p>";
    }
  }
  $o .= "</$LIST{$open}[0]>" if $open ne '' && $LIST{$open};
  return $o;
}

# ---------- walk the body: paragraphs and tables in order ----------
(my $body = $doc) =~ s/.*?<w:body>//s;
my @blocks;
while ($body =~ /(<w:tbl>.*?<\/w:tbl>)|(<w:p[ >].*?<\/w:p>)/gs) {
  if (defined $1) {
    my $tb = $1; my @rows;
    while ($tb =~ /<w:tr[ >](.*?)<\/w:tr>/gs) {
      my $tr = $1; my @cells;
      while ($tr =~ /<w:tc>(.*?)<\/w:tc>/gs) { my $tc = $1; my @p; push @p, para($1) while $tc =~ /(<w:p[ >].*?<\/w:p>)/gs; push @cells, \@p; }
      push @rows, \@cells;
    }
    push @blocks, { tbl => \@rows };
  } else { push @blocks, { p => para($2) } }
}
sub ctext { join ' ', grep { $_ ne '' } map { $_->{text} } @{ $_[0] } }

my $FONTS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'
  . '<link href="https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700&family=Roboto+Serif:opsz,wdth,wght@8..144,75,400;8..144,75,500&display=swap" rel="stylesheet">';

sub page {
  my ($title, $foot, $main) = @_;
  return <<"HTML";
<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>$title — VSQC Pvt. Ltd.</title>
$FONTS
<link rel="stylesheet" href="doc.css">
<style>\@page { \@bottom-left { content: "$foot"; } }</style>
</head><body>
$main
</body></html>
HTML
}

my $LOGO = '<img class="logo" src="../../assets/vsqc-logo.png" alt="VSQC Pvt. Ltd.">';
my $LEGAL = 'Vaishno Sai Quality Consultants Pvt. Ltd.';

# =====================================================================
if ($kind eq 'esg') {
  my (@toc, @approve, @md, @pol, $title);
  my $phase = 'front';
  for (my $i = 0; $i < @blocks; $i++) {
    my $b = $blocks[$i];
    if ($b->{p}) {
      my $p = $b->{p};
      if ($p->{style} eq 'Title') { $title = $p->{text}; next; }
      if ($p->{style} eq 'TOC1') { (my $t = $p->{text}) =~ s/\s*\d+$//; push @toc, $t; next; }
      if ($p->{style} eq 'Heading1' && $phase eq 'front') { $phase = 'md'; push @md, { %$p, h => 1 }; next; }
      # the one policy whose reference block is plain paragraphs, not a table
      if ($p->{style} eq 'TableParagraph' && $p->{text} eq 'Reference') {
        my @v = map { $blocks[$_]{p} ? $blocks[$_]{p}{text} : '' } $i + 1 .. $i + 5;
        push @pol, { ref => $v[0], title => $v[2], resp => $v[4], rows => [] }; $phase = 'pol'; $i += 5; next;
      }
      push @md, $p if $phase eq 'md';
      next;
    }
    my @rows = @{ $b->{tbl} };
    my $first = ctext($rows[0][0] || []);
    if ($phase eq 'front') { @approve = @rows; next; }
    if ($first eq 'Reference') {
      my %f = map { (ctext($_->[0]) => $_->[1]) } @rows;
      push @pol, { ref => ctext($f{'Reference'}), title => ctext($f{'Policy Title'}), resp => ctext($f{'Responsibility'}), rows => [] };
      $phase = 'pol'; next;
    }
    next unless @pol;
    for my $r (@rows) {
      my $label = ctext($r->[0] || []); my @c = @{ $r->[1] || [] };
      if ($label eq '' && @{ $pol[-1]{rows} }) { push @{ $pol[-1]{rows}[-1]{paras} }, @c; }
      else { push @{ $pol[-1]{rows} }, { label => $label, paras => [@c] }; }
    }
  }

  # cover + approval
  my %ap = map { (ctext($_->[0]) => $_->[1]) } @approve;
  my $by = join '<br>', map { $_->{text} } grep { $_->{text} ne '' } @{ $ap{'Name, Designation'} || [] };
  my $date = ctext($ap{'Date'} || []);
  my $main = <<"HTML";
<section class="cover">
  <div class="cover__top">$LOGO</div>
  <div class="cover__mid">
    <p class="eyebrow">Sustainability at VSQC</p>
    <h1 class="cover__title">$title</h1>
    <p class="cover__sub">Verity, Sustainability, Quality, Continuous Improvement</p>
  </div>
  <table class="approve">
    <tr><th>Approved By</th><td><img src="sign-varun-mathur.jpg" alt="Signature"></td></tr>
    <tr><th>Name, Designation</th><td>$by</td></tr>
    <tr><th>Date</th><td>$date</td></tr>
  </table>
  <p class="cover__legal">$LEGAL</p>
</section>
HTML
  # contents
  my @ids;
  $main .= qq{<section class="toc"><h2 class="toc__title">Contents</h2><ol class="toc__list">};
  for my $k (0 .. $#toc) { my $id = "s$k"; push @ids, $id; $main .= qq{<li><a href="#$id"><span class="toc__n">} . sprintf('%02d', $k + 1) . qq{</span><span class="toc__t">$toc[$k]</span></a></li>}; }
  $main .= '</ol></section>';
  # MD message
  my ($mdh, @mdp) = @md;
  $main .= qq{<section class="md" id="$ids[0]"><p class="eyebrow">Message</p><h2 class="sec-title">$mdh->{text}</h2><div class="md__body">} . flow(join_lines(@mdp)) . '</div></section>';
  # policies
  for my $k (0 .. $#pol) {
    my $P = $pol[$k];
    my ($code, $ver) = $P->{ref} =~ /^(\S+)\s+(Version:.*)$/ ? ($1, $2) : ($P->{ref}, '');
    my $id = $ids[$k + 1] // "p$k";
    $main .= qq{<section class="policy" id="$id"><header class="policy__head"><p class="eyebrow">Policy } . sprintf('%02d', $k + 1) . qq{ of } . scalar(@pol) . qq{</p><h2 class="sec-title">$P->{title}</h2>}
      . qq{<dl class="meta"><div><dt>Reference</dt><dd>$code</dd></div>} . ($ver ? qq{<div><dt>Version</dt><dd>} . ($ver =~ s/^Version:\s*//r) . '</dd></div>' : '')
      . qq{<div><dt>Responsibility</dt><dd>$P->{resp}</dd></div></dl></header><table class="rows">};
    for my $r (@{ $P->{rows} }) { $main .= qq{<tr><th>$r->{label}</th><td>} . flow(join_lines(@{ $r->{paras} })) . '</td></tr>'; }
    $main .= '</table></section>';
  }
  print page($title, "$LEGAL · $title", $main);
}

# =====================================================================
elsif ($kind eq 'posh') {
  my @ps; my @annex; my $in_annex = 0;
  for my $b (@blocks) {
    if ($b->{tbl}) { @annex = @{ $b->{tbl} }; next; }
    push @ps, $b->{p};
  }
  my @t = grep { $_->{text} ne '' } @ps;
  my $title = $t[0]{text}; my $sub = $t[1]{text};
  my @rest = @ps; shift @rest while @rest && $rest[0]{text} ne $sub; shift @rest;
  my $effective = '';
  if (-e "$dir/word/footer1.xml") { my $f = slurp("$dir/word/footer1.xml"); $effective = join '', $f =~ /<w:t(?: [^>]*)?>([^<]*)<\/w:t>/g; $effective =~ s/\s+/ /g; $effective =~ s/^ | $//g; }

  # split into sections at whole-bold paragraphs; the last lines are the approval
  my @secs = ({ h => '', ps => [] });
  my (@approved, $seen_appr);
  for my $p (@rest) {
    if ($p->{text} eq 'Approved by') { $seen_appr = 1; next; }
    if ($seen_appr) { push @approved, split /\s{2,}|\s(?=Naveli)/, $p->{text} if $p->{text} ne ''; next; }
    if ($p->{allbold}) { push @secs, { h => $p->{text}, ps => [] }; next; }
    push @{ $secs[-1]{ps} }, $p;
  }
  my $main = <<"HTML";
<section class="doc-head">
  <div class="doc-head__top">$LOGO<p class="doc-head__tag">Sustainability at VSQC</p></div>
  <p class="eyebrow">Policy</p>
  <h1 class="doc-title">$title</h1>
  <p class="doc-sub">$sub</p>
  <dl class="meta"><div><dt>Company</dt><dd>$LEGAL</dd></div><div><dt>Effective</dt><dd>@{[ $effective =~ s/^Effective\s*//r ]}</dd></div></dl>
</section>
HTML
  for my $s (@secs) {
    next if $s->{h} eq '' && !grep { $_->{text} ne '' } @{ $s->{ps} };
    my $annex = $s->{h} =~ /^Annexure/;
    $main .= '<section class="block' . ($annex ? ' block--annex' : '') . '">' . ($s->{h} ne '' ? "<h2 class=\"block__title\">$s->{h}</h2>" : '');
    $main .= flow(join_lines(@{ $s->{ps} }));
    if ($annex && @annex) {
      my ($hd, @body) = @annex;
      $main .= '<table class="grid"><thead><tr>' . join('', map { '<th>' . ctext($_) . '</th>' } @$hd) . '</tr></thead><tbody>';
      $main .= '<tr>' . join('', map { '<td>' . ctext($_) . '</td>' } @$_) . '</tr>' for @body;
      $main .= '</tbody></table>';
    }
    $main .= '</section>';
  }
  $main .= '<section class="approval"><p class="approval__label">Approved by</p><div class="approval__names">' . join('', map { "<p>$_</p>" } @approved) . '</div></section>';
  print page('POSH Policy', "$LEGAL · Prevention of Sexual Harassment of Women at Workplace Policy", $main);
}
