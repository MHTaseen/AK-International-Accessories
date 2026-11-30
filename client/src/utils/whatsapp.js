export function normalizeWhatsAppDigits(rawPhone) {
  const digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  // Auto-prepend Bangladesh country code 88 for local 11-digit 01XXXXXXXXX numbers
  if (digits.length === 11 && digits.startsWith('01')) {
    return `88${digits}`;
  }
  return digits;
}

export function getProductDisplayTitle(product) {
  if (!product) return 'Product';
  if (product.title) return product.title;
  const first = Array.isArray(product.fields) && product.fields[0];
  return first?.value || first?.label || product.categoryName || 'Product';
}

/**
 * Builds a WhatsApp link for a customer to contact the Admin about a specific product.
 */
export function buildAdminProductWhatsAppUrl(product, adminWhatsappNumber = '') {
  const adminDigits = normalizeWhatsAppDigits(adminWhatsappNumber);
  const title = getProductDisplayTitle(product);
  const category = product?.categoryName ? ` (${product.categoryName})` : '';
  const fieldSummary = Array.isArray(product?.fields)
    ? product.fields
        .slice(0, 4)
        .map((f) => `${f.label}: ${f.value}`)
        .join(' | ')
    : '';

  const text = `Hello AK iNTERNATIONAL, I am interested in this product: ${title}${category}${
    fieldSummary ? ` — ${fieldSummary}` : ''
  }. Please share availability and booking details.`;

  return adminDigits
    ? `https://wa.me/${adminDigits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}

/**
 * Builds a WhatsApp link for the Admin to directly contact a client who added a product to cart.
 */
export function buildClientWhatsAppUrl({ customerPhone, customerName, productTitle, categoryName }) {
  const clientDigits = normalizeWhatsAppDigits(customerPhone);
  const catPart = categoryName ? ` (${categoryName})` : '';
  const text = `Hello ${customerName || 'there'}, this is AK iNTERNATIONAL Accessories. We noticed you added "${productTitle}"${catPart} to your cart. Would you like to confirm your booking or need any assistance?`;

  return clientDigits
    ? `https://wa.me/${clientDigits}?text=${encodeURIComponent(text)}`
    : `https://wa.me/?text=${encodeURIComponent(text)}`;
}
