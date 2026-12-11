import crypto from 'node:crypto';
import ApiError from '../../../utils/ApiError.js';

export const computeContentDigest = (bodyString) => {
  const hash = crypto
    .createHash('sha256')
    .update(bodyString, 'utf8')
    .digest('base64');
  return `sha-256=:${hash}:`;
};

export const signHttpRequest = ({
  method,
  url,
  headers = {},
  body,
  keyId,
  privateKeyPem,
  created = Math.floor(Date.now() / 1000),
}) => {
  if (!keyId || !privateKeyPem) {
    throw ApiError.badRequest(
      'Open Payments signing requires keyId and privateKeyPem'
    );
  }

  const parsedUrl = new URL(url);
  const normalizedMethod = method.toUpperCase();
  const normalizedHeaders = { ...headers };

  const coveredComponents = ['@method', '@target-uri'];

  if (normalizedHeaders.authorization) {
    coveredComponents.push('authorization');
  }

  if (body !== undefined && body !== null) {
    const bodyString = typeof body === 'string' ? body : JSON.stringify(body);
    normalizedHeaders['content-digest'] = computeContentDigest(bodyString);
    if (!normalizedHeaders['content-type']) {
      normalizedHeaders['content-type'] = 'application/json';
    }
    coveredComponents.push('content-digest', 'content-type');
  }

  const componentLines = coveredComponents.map((component) => {
    if (component === '@method') {
      return `"@method": ${normalizedMethod}`;
    }
    if (component === '@target-uri') {
      return `"@target-uri": ${parsedUrl.toString()}`;
    }
    return `"${component}": ${normalizedHeaders[component]}`;
  });

  const componentsList = coveredComponents.map((c) => `"${c}"`).join(' ');
  const signatureParams = `(${componentsList});created=${created};keyid="${keyId}";alg="ed25519"`;
  const signatureBase = `${componentLines.join('\n')}\n"@signature-params": ${signatureParams}`;

  let privateKey;
  try {
    privateKey = crypto.createPrivateKey(privateKeyPem);
  } catch {
    throw ApiError.badRequest('Invalid Open Payments Ed25519 privateKeyPem');
  }

  const signatureBytes = crypto.sign(
    null,
    Buffer.from(signatureBase, 'utf8'),
    privateKey
  );

  return {
    ...normalizedHeaders,
    'signature-input': `sig1=${signatureParams}`,
    signature: `sig1=:${signatureBytes.toString('base64')}:`,
  };
};

export const createOpenPaymentsHttpClient = ({ fetchImpl = fetch } = {}) => {
  const requestJson = async ({
    method = 'GET',
    url,
    headers = {},
    body,
    signing,
  }) => {
    const bodyString =
      body !== undefined && body !== null ? JSON.stringify(body) : undefined;

    let finalHeaders = {
      accept: 'application/json',
      ...headers,
    };

    if (bodyString !== undefined && !finalHeaders['content-type']) {
      finalHeaders['content-type'] = 'application/json';
    }

    if (signing) {
      finalHeaders = signHttpRequest({
        method,
        url,
        headers: finalHeaders,
        body: bodyString,
        keyId: signing.keyId,
        privateKeyPem: signing.privateKeyPem,
      });
    }

    let response;
    try {
      response = await fetchImpl(url, {
        method,
        headers: finalHeaders,
        body: bodyString,
      });
    } catch (error) {
      throw new ApiError(
        502,
        `Open Payments provider network request failed: ${error.message}`
      );
    }

    const rawText = await response.text();
    let parsedBody = null;
    if (rawText) {
      try {
        parsedBody = JSON.parse(rawText);
      } catch {
        parsedBody = { rawText };
      }
    }

    if (!response.ok) {
      const detailMessage =
        parsedBody?.error_description ||
        parsedBody?.message ||
        parsedBody?.error ||
        `HTTP ${response.status}`;

      throw new ApiError(
        502,
        `Open Payments provider rejected request (${response.status}): ${detailMessage}`
      );
    }

    return parsedBody;
  };

  return {
    requestJson,
  };
};
