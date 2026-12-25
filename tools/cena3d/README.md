# Cena 3D da abertura e das capas

Gera as imagens e os filmes de `public/arte/`. Precisa do Blender como módulo do Python (`pip install bpy`) e do arquivo
`set.glb` nesta pasta: é o modelo "A Beautiful Game" do repositório glTF-Sample-Assets da Khronos (CC BY 4.0, crédito em
`public/licencas/pecas-3d.txt`). O modelo não fica no repositório.

```bash
python capas.py taticas 1200 800 200 saida        # também: finais, repertorio
python filme.py paisagem 48 1600 900 48 saida      # também: retrato 48 720 1280
```

O último quadro do filme é a vista de cima exata, com as 8 casas ocupando 80% do lado menor do quadro. O tabuleiro jogável
de `src/components/Palco.tsx` é posicionado por essa conta: se mudar `FR` ou o deslocamento da câmera, mude lá também.

Quadros para vídeo (o `.webm` é a alternativa para navegadores sem H.264):

```bash
ffmpeg -framerate 24 -i saida/%03d.png -c:v libx264 -crf 23 -preset slow -pix_fmt yuv420p -movflags +faststart -an abertura-paisagem.mp4
ffmpeg -framerate 24 -i saida/%03d.png -c:v libvpx-vp9 -crf 33 -b:v 0 -pix_fmt yuv420p -an abertura-paisagem.webm
```
