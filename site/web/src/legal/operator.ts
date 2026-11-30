/**
 * The operator of this site: the facts the imprint and the privacy page both name. One place,
 * so the two pages cannot disagree. The address, the phone number and the VAT ID are the
 * owner's published business data, the same as on the sibling sites. The email address is an
 * assumption the owner confirms.
 */
export const OPERATOR = {
  name: 'Simon Ostendorf',
  street: 'Frankenstr. 8',
  postalCode: '52070',
  city: 'Aachen',
  country: 'Germany',
  phone: '+49 1573 0971784',
  phoneHref: 'tel:+4915730971784',
  email: 'simon@ostendorf.dev',
  vatId: 'DE362164357',
} as const

/** The key under which the browser keeps the colour scheme, named in the privacy text. */
export const STORAGE = {
  themeKey: 'govue-theme',
  /**
   * The cookie the server reads, when a browser sends it, to pick the language of a redirect.
   * This site never sets it.
   */
  languageCookie: 'govue-language',
} as const
