// El destinatario se define en "To Email" de la plantilla de EmailJS.
export const emailjs = {
  service_id: 'service_vdtb75b',
  template_id: 'template_n42z2th',
  user_id: 'VDUBrVmh5mSJsZeXC', // Public Key
};

export const correoConfigurado = Object.values(emailjs).every(valor => valor.trim());
