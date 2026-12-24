#!/bin/sh
# Rebuild the two branded policy PDFs into ../../docs/
#   sh make.sh <unzipped ESG docx dir> <unzipped POSH docx dir>
set -e
cd "$(dirname "$0")"
perl make.pl esg  "$1" > esg.html
perl make.pl posh "$2" > posh.html
CHROME="/c/Program Files/Google/Chrome/Application/chrome.exe"
mkdir -p ../../docs
for d in esg:VSQC-ESG-Policies-Manual posh:VSQC-POSH-Policy; do
  src=${d%%:*}; out=${d#*:}
  "$CHROME" --headless=new --disable-gpu --no-pdf-header-footer --virtual-time-budget=15000 \
    --print-to-pdf="$(cygpath -w "$PWD/../../docs/$out.pdf")" "file:///$(cygpath -m "$PWD/$src.html")" 2>/dev/null
done
ls -l ../../docs
