/**
 * Photos for onboarding and the sign-in / sign-up screens.
 * shop, checkout, stock, service: M-TAI's own retail photos.
 * driver: Unsplash photo HhlApcVri0g (Unsplash License).
 */
export const AUTH_IMAGES = {
  shop: require('../../assets/onboarding/shop.jpg'),
  checkout: require('../../assets/onboarding/checkout.jpg'),
  stock: require('../../assets/onboarding/stock.jpg'),
  service: require('../../assets/onboarding/service.jpg'),
  driver: require('../../assets/onboarding/driver.jpg'),
} as const;

export type AuthImageKey = keyof typeof AUTH_IMAGES;
