#!/bin/bash
# Arma el video ficticio de la "solución" (30 s, 1280x720): la pantalla del
# importador de Transportes del Sur, el botón Exportar a Excel y el archivo
# descargado. Lo que se elige como "dónde se ve" es el 0:20.
#   make-video.sh <salida.mp4>
set -euo pipefail
OUT=${1:?salida}
F=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
FB=/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf
[ -f "$F" ] || { echo "falta la fuente $F" >&2; exit 1; }
t() { echo "drawtext=fontfile=$2:text='$1':fontcolor=$3:fontsize=$4:x=$5:y=$6${7:+:enable='$7'}"; }
VF=$(cat <<V | tr '\n' ',' | sed 's/,$//'
drawbox=x=0:y=0:w=1280:h=64:color=0x0f3d3a:t=fill
$(t 'Transportes del Sur · Importador de maestros' $FB white 26 32 18)
drawbox=x=40:y=100:w=1200:h=560:color=white:t=fill
$(t 'Importación del 3 de diciembre' $FB 0x1f2937 30 72 130)
$(t '1.240 filas importadas · 0 errores' $F 0x15803d 24 72 178)
drawbox=x=72:y=230:w=1136:h=44:color=0xe5e7eb:t=fill
$(t 'Código        Razón social                    CUIT              Alta' $FB 0x374151 20 88 242)
$(t 'C-0001        Frigorífico Las Lomas SA        30-71234567-1     02/12' $F 0x374151 20 88 292)
$(t 'C-0002        Distribuidora Norte SRL         30-70987654-3     02/12' $F 0x374151 20 88 332)
$(t 'C-0003        Lácteos del Valle SA            30-69876543-9     01/12' $F 0x374151 20 88 372)
$(t 'C-0004        Agroinsumos Pampa SRL           33-71122334-9     01/12' $F 0x374151 20 88 412)
drawbox=x=900:y=128:w=300:h=60:color=0x0f766e:t=fill:enable='gte(t,8)'
$(t 'Exportar a Excel' $FB white 26 '900+(300-text_w)/2' '128+(60-text_h)/2' 'gte(t,8)')
drawbox=x=896:y=124:w=308:h=68:color=0xf59e0b:t=4:enable='between(t,11,14)'
drawbox=x=72:y=470:w=1136:h=150:color=0xf1f5f9:t=fill:enable='between(t,13,19.99)'
$(t 'Generando resultado-importacion.xlsx…' $F 0x334155 26 110 530 'between(t,13,19.99)')
drawbox=x=72:y=470:w=1136:h=150:color=0xdcfce7:t=fill:enable='gte(t,20)'
$(t '✓ resultado-importacion.xlsx descargado' $FB 0x166534 30 110 505 'gte(t,20)')
$(t '1.240 filas · hoja Clientes y hoja Errores · listo para mandar a administración' $F 0x166534 22 110 560 'gte(t,20)')
V
)
nice -n 15 ffmpeg -loglevel error -y -f lavfi -i "color=c=0xf3f4f6:s=1280x720:r=25:d=30" -vf "$VF" \
  -c:v libx264 -pix_fmt yuv420p -movflags +faststart "$OUT"
