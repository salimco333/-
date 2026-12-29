# Third-party notices

## Default realistic avatar — Microsoft Rocketbox `Female_Adult_15`

- Bundled file: the modified `Female_Adult_15.mid.glb` (mid level:
  1024 px textures, 67 face shapes — 52 ARKit blendshapes and 15 Oculus
  visemes), stored in this repository as base64 text parts
  (`public/avatars/Female_Adult_15.mid.glb.b64.part1.txt` …
  `part4.txt`, with `Female_Adult_15.mid.glb.b64.json` recording the
  byte length and SHA-256). The application decodes the parts back to
  the exact GLB bytes at load time and verifies the SHA-256 before
  use; the encoded form is the same MIT-licensed modified Rocketbox
  model, not a different asset.
- Character: `Female_Adult_15` from the Microsoft Rocketbox library of
  rigged human avatars.
- Conversion to optimised glTF for three.js: the `rocketbox-threejs`
  project, <https://github.com/ch-bas/rocketbox-threejs> (release 0.3.0,
  file SHA-256 verified against that project's published `index.json`).
- Original library: Microsoft Rocketbox,
  <https://github.com/microsoft/Microsoft-Rocketbox>.
- Licence: MIT (full text below). The bundled avatar is a modified version
  of the Rocketbox character: its face/body/hair textures were repainted
  (fair warm skin, dark-brown hair, brows and eyes, rose lips, soft blush)
  and its head vertices were subtly reshaped (softer jaw/chin, lifted
  cheeks, fuller lips) for Rafiqa AI's Arabic beauty restyle. The rig,
  skin weights and all 67 face shapes are unchanged. The application's
  bone-name and face-shape alias tables were also extended so its
  3ds Max Biped rig and `AK_`/`AA_VI_` prefixed morph names bind to the
  existing motion engine.

If you use the Rocketbox avatars in research, the original authors ask you
to consider citing: Gonzalez-Franco M, et al. (2020). *The Rocketbox
Library and the Utility of Freely Available Rigged Avatars.* Frontiers in
Virtual Reality 1:561558. doi:10.3389/frvir.2020.561558

This project is not affiliated with or endorsed by Microsoft.

### MIT License (Microsoft Rocketbox)

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
