"""Gera os ícones do launcher Android (mipmap) a partir do ícone base.
Uso: python3 scripts/apply_icon.py
Lê resources/icon.png (512x512) e gera os PNGs ic_launcher,
ic_launcher_round, ic_launcher_foreground e ic_launcher_background
em android/app/src/main/res/mipmap-*/.
O ícone base já tem fundo escuro (#12121a), para o launcher não
mostrar cantos brancos.
"""
import os
from PIL import Image

DARK = (18, 18, 26)
RES = 'android/app/src/main/res'
SRC = 'resources/icon.png'


def main():
    im = Image.open(SRC).convert('RGB')
    if im.size != (512, 512):
        im = im.resize((512, 512), Image.LANCZOS)
    launcher = {'mipmap-mdpi': 48, 'mipmap-hdpi': 72, 'mipmap-xhdpi': 96,
                'mipmap-xxhdpi': 144, 'mipmap-xxxhdpi': 192}
    foreground = {'mipmap-mdpi': 108, 'mipmap-hdpi': 162, 'mipmap-xhdpi': 216,
                  'mipmap-xxhdpi': 324, 'mipmap-xxxhdpi': 432}
    for dname, size in launcher.items():
        os.makedirs(os.path.join(RES, dname), exist_ok=True)
        icon = im.resize((size, size), Image.LANCZOS)
        icon.save(os.path.join(RES, dname, 'ic_launcher.png'))
        icon.save(os.path.join(RES, dname, 'ic_launcher_round.png'))
    for dname, size in foreground.items():
        os.makedirs(os.path.join(RES, dname), exist_ok=True)
        im.resize((size, size), Image.LANCZOS).save(
            os.path.join(RES, dname, 'ic_launcher_foreground.png'))
        Image.new('RGB', (size, size), DARK).save(
            os.path.join(RES, dname, 'ic_launcher_background.png'))
    print('Ícones do launcher gerados em ' + RES)


if __name__ == '__main__':
    main()
