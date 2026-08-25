/** Classify picker search text so queries stay narrow on large tables. */

export function isDigitQuery(q: string): boolean {
  return /^\d{2,}$/.test(q.replace(/[\s+()-]/g, ""));
}

export function isGstLikeQuery(q: string): boolean {
  return /^[0-9]{2}[A-Z]{5}/i.test(q.replace(/\s+/g, ""));
}

export function isCustomerCodeQuery(q: string): boolean {
  return /^cus[-]?\d/i.test(q.trim());
}

/** Serial / SKU style: no spaces, mostly alphanumeric. */
export function isSerialLikeQuery(q: string): boolean {
  const t = q.trim();
  if (t.length < 3 || /\s/.test(t)) return false;
  return /^[A-Za-z0-9][A-Za-z0-9\-_/]*$/.test(t);
}
