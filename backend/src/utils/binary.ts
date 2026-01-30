/**
 * Utility functions for encoding/decoding binary data (Yjs updates)
 * to/from base64 strings for WebSocket transmission
 */

export function encodeUint8ArrayToBase64(data: Uint8Array): string {
  return Buffer.from(data).toString('base64');
}

export function decodeBase64ToUint8Array(base64: string): Uint8Array {
  return new Uint8Array(Buffer.from(base64, 'base64'));
}
