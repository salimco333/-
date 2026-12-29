// Bundled realistic default avatar (Microsoft Rocketbox Female_Adult_15,
// modified, MIT; see THIRD_PARTY_NOTICES.md).
//
// The GLB is stored as base64 text parts under public/avatars/ so the
// model can live in the public GitHub repository, whose tooling only
// carries UTF-8 files. At load time the parts are fetched, joined,
// decoded back to the exact GLB bytes and verified against the
// SHA-256 recorded in the manifest before being handed to the normal
// external-avatar loader. User-imported VRM/GLB files are unaffected.

export const DEFAULT_AVATAR_FILE_NAME = 'Female_Adult_15.mid.glb';

interface EncodedAvatarManifest {
  fileName: string;
  encoding: string;
  parts: string[];
  byteLength: number;
  sha256: string;
}

function base64ToArrayBuffer(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function fetchDefaultAvatarBuffer(
  baseUrl: string = import.meta.env.BASE_URL,
): Promise<ArrayBuffer> {
  const manifestUrl = `${baseUrl}avatars/${DEFAULT_AVATAR_FILE_NAME}.b64.json`;
  const manifestResponse = await fetch(manifestUrl);
  if (!manifestResponse.ok) {
    throw new Error(
      `تعذّر تحميل الشخصية الواقعية الافتراضية (${manifestResponse.status}).`,
    );
  }
  const manifest = (await manifestResponse.json()) as EncodedAvatarManifest;
  if (manifest.encoding !== 'base64' || !Array.isArray(manifest.parts)) {
    throw new Error('بيانات الشخصية الواقعية الافتراضية غير صالحة.');
  }

  const partTexts = await Promise.all(
    manifest.parts.map(async (part) => {
      const response = await fetch(`${baseUrl}avatars/${part}`);
      if (!response.ok) {
        throw new Error(
          `تعذّر تحميل الشخصية الواقعية الافتراضية (${response.status}).`,
        );
      }
      return response.text();
    }),
  );

  const buffer = base64ToArrayBuffer(partTexts.join('').replace(/\s+/g, ''));
  if (buffer.byteLength !== manifest.byteLength) {
    throw new Error('حجم الشخصية الواقعية الافتراضية غير مطابق.');
  }
  const digest = await sha256Hex(buffer);
  if (digest !== manifest.sha256) {
    throw new Error('فشل التحقق من سلامة الشخصية الواقعية الافتراضية.');
  }
  return buffer;
}
