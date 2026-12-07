import * as Clipboard from 'expo-clipboard';

/** Metni panoya kopyalar; başarılıysa true döner. */
export async function copyToClipboard(text) {
  if (!text) return false;
  try {
    await Clipboard.setStringAsync(String(text));
    return true;
  } catch (error) {
    console.log('Clipboard error:', error);
    return false;
  }
}
