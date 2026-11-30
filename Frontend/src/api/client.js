import { API_BASE_URL } from './config';

let authToken = null;
let unauthorizedHandler = null;

/** AuthContext tarafından çağrılır; tüm isteklere bu token eklenir. */
export function setAuthToken(token) {
  authToken = token || null;
}

/** Oturum geçersizleştiğinde (401) çağrılacak fonksiyon — genelde logout. */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

export class ApiError extends Error {
  constructor(message, status, data) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

/** Backend'in döndürdüğü hata gövdesinden kullanıcıya gösterilecek mesajı çıkarır. */
export function getErrorMessage(data, fallback) {
  if (!data) return fallback;
  if (typeof data === 'string') return data.trim() || fallback;
  return data.message || data.error || data.title || fallback;
}

async function parseBody(response) {
  if (response.status === 204) return null;

  const text = await response.text();
  if (!text) return null;

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

/**
 * Backend'e istek atar. Token'ı otomatik ekler, JSON gövdeyi çözer.
 * Başarısız yanıtta Türkçe mesajlı ApiError fırlatır; 401'de oturumu kapatır.
 *
 * @param {string} path  '/api/...' biçiminde yol (veya tam URL)
 * @param {object} [options]
 * @param {string} [options.method='GET']
 * @param {any}    [options.body]          JSON'a çevrilir
 * @param {boolean}[options.auth=true]     false ise token eklenmez (login/register)
 * @param {string} [options.errorMessage]  sunucu mesaj vermezse gösterilecek metin
 */
export async function apiFetch(path, { method = 'GET', body, headers, auth = true, errorMessage = 'İşlem tamamlanamadı' } = {}) {
  const url = path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
  const requestToken = auth ? authToken : null;

  const requestHeaders = { Accept: 'application/json', ...headers };
  if (body !== undefined) requestHeaders['Content-Type'] = 'application/json';
  if (requestToken) requestHeaders.Authorization = `Bearer ${requestToken}`;

  let response;
  try {
    response = await fetch(url, {
      method,
      headers: requestHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Sunucuya bağlanılamadı. İnternet bağlantını kontrol et.', 0, null);
  }

  const data = await parseBody(response);

  if (!response.ok) {
    if (response.status === 401 && auth) {
      // Yalnızca isteği atan oturum hâlâ geçerliyse çıkış yap (eş zamanlı isteklerde tekrar tetiklenmesin).
      if (requestToken && requestToken === authToken && unauthorizedHandler) {
        unauthorizedHandler();
      }
      throw new ApiError('Oturumun sona erdi. Lütfen tekrar giriş yap.', 401, data);
    }
    throw new ApiError(getErrorMessage(data, errorMessage), response.status, data);
  }

  return data;
}

/** Sunucudaki göreli dosya yolunu (ör. grup fotoğrafı) tam URL'ye çevirir. */
export function resolveApiUrl(path) {
  if (!path) return null;
  return path.startsWith('http') ? path : `${API_BASE_URL}${path}`;
}
