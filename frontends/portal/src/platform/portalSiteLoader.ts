export async function loadPhoneLogin() {
  return require('../core/phone-login') as typeof import('../core/phone-login');
}
