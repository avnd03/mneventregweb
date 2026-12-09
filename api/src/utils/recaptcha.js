async function verifyRecaptcha(token, secretKey, remoteIp) {
  if (!secretKey) {
    return { success: false, message: 'reCAPTCHA secret key is not configured.' };
  }
  if (!token) {
    return { success: false, message: 'Please complete the Google reCAPTCHA verification.' };
  }

  const params = new URLSearchParams();
  params.append('secret', secretKey);
  params.append('response', token);
  if (remoteIp) {
    params.append('remoteip', remoteIp);
  }

  const response = await fetch('https://www.google.com/recaptcha/api/siteverify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });

  if (!response.ok) {
    return { success: false, message: 'Unable to reach Google reCAPTCHA service.' };
  }

  const data = await response.json();
  if (!data.success) {
    return {
      success: false,
      message: 'Google reCAPTCHA verification failed. Please try again.',
      errorCodes: data['error-codes'] || [],
    };
  }

  return { success: true };
}

module.exports = {
  verifyRecaptcha,
};
