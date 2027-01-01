/**
 * RoutesFlow Client-Side Encryption Module (AES-GCM 256-bit)
 */

async function deriveKey(passphrase, salt) {
  const encoder = new TextEncoder();
  const keyMaterial = await window.crypto.subtle.importKey(
    'raw',
    encoder.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt,
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

export async function encryptPayload(plainText, passphrase) {
  if (!passphrase) return plainText; // Skip encryption if no key provided
  const encoder = new TextEncoder();
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);

  const encryptedContent = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    encoder.encode(plainText)
  );

  return JSON.stringify({
    isEncrypted: true,
    cipherText: btoa(String.fromCharCode(...new Uint8Array(encryptedContent))),
    salt: btoa(String.fromCharCode(...salt)),
    iv: btoa(String.fromCharCode(...iv)),
  });
}

export async function decryptPayload(encryptedBundleString, passphrase) {
  try {
    const bundle = JSON.parse(encryptedBundleString);
    if (!bundle.isEncrypted) return encryptedBundleString;

    const decoder = new TextDecoder();
    const salt = Uint8Array.from(atob(bundle.salt), (c) => c.charCodeAt(0));
    const iv = Uint8Array.from(atob(bundle.iv), (c) => c.charCodeAt(0));
    const cipherText = Uint8Array.from(atob(bundle.cipherText), (c) => c.charCodeAt(0));

    const key = await deriveKey(passphrase, salt);

    const decryptedContent = await window.crypto.subtle.decrypt(
      { name: 'AES-GCM', iv },
      key,
      cipherText
    );

    return decoder.decode(decryptedContent);
  } catch (err) {
    alert('Decryption failed! Wrong secret passphrase or corrupted data.');
    return '';
  }
}