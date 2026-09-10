import { expect, test, type Page } from '@playwright/test';
import { mockUnauthenticatedApi } from './helpers';

const link = {provider:'google', identifier:'person@example.test', token:'a'.repeat(64), expiresAt:Date.now()+600000};
const user = {id:42, username:'person', email:link.identifier, birthdayRequired:false};
async function setup(page: Page, {pending = true, twoFactor = false, contextError = false} = {}) {
  await mockUnauthenticatedApi(page);
  await page.emulateMedia({reducedMotion:'reduce'});
  const state = {pending, twoFactor, signedIn:false, submissions:[] as Record<string, unknown>[], cancelled:false};
  await page.route('**/rora/main/auth/oauth/link-context', route => {
    if(route.request().method()==='DELETE') {
      state.pending=false;state.twoFactor=false;state.cancelled=true;
      return route.fulfill({json:{cancelled:true}});
    }
    if(contextError)return route.fulfill({status:503,json:{}});
    return route.fulfill({json:{link:state.pending?link:null,twoFactorRequired:state.twoFactor}});
  });
  await page.route('**/rora/main/login', route => {
    const body=route.request().postDataJSON();state.submissions.push(body);
    if(body.password==='wrong')return route.fulfill({status:401,json:{message:'Incorrect password.',code:'invalid_credentials'}});
    if(twoFactor) {state.twoFactor=true;return route.fulfill({json:{twoFactorRequired:true,successful:false}});}
    state.signedIn=true;
    return route.fulfill({json:{successful:true,user,...(body.oauthLinkToken?{linkedProvider:'google'}:{})}});
  });
  await page.route('**/rora/main/auth/2fa/verify', route => {
    state.submissions.push(route.request().postDataJSON());state.signedIn=true;
    return route.fulfill({json:{successful:true,user,...(state.pending?{linkedProvider:'google'}:{})}});
  });
  await page.route('**/rora/main/me', route => route.fulfill({json:{user:state.signedIn?user:null}}));
  await page.route('**/rora/main/legal/consent-status', route => route.fulfill({json:{acceptedAll:true}}));
  return state;
}

for(const viewport of [{width:320,height:568},{width:375,height:667},{width:390,height:844},{width:834,height:1194},{width:1366,height:768}]) {
  test(`matching email confirmation works at ${viewport.width}px`, async ({page}) => {
    await page.setViewportSize(viewport);const state=await setup(page);
    await page.goto('/login?error=oauth_email_match_confirm_link&provider=google&next=/contact');
    await expect(page.getByLabel('Email or Username')).toHaveValue(link.identifier);
    await expect(page.getByRole('button',{name:'Continue without connecting'})).toBeVisible();
    await expect(page.locator('.auth-entry-alert').getByText('Connect Google to your Rora account')).toBeVisible();
    await expect(page.getByRole('button',{name:'Sign in and connect Google'})).toBeEnabled();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight+1)).toBe(true);
    expect(await page.locator('.login-form-content').evaluate(el => el.getBoundingClientRect().bottom <= document.querySelector('.login-footer')!.getBoundingClientRect().top)).toBe(true);
    await page.screenshot({path:`/tmp/rora-oauth-link-${viewport.width}.png`,fullPage:true});
    await page.getByLabel('Password',{exact:true}).fill('wrong');
    await page.getByRole('button',{name:'Sign in and connect Google'}).click();
    await expect(page.getByText('Incorrect password.',{exact:true})).toBeVisible();
    await page.getByLabel('Password',{exact:true}).fill('correct');
    await page.getByRole('button',{name:'Sign in and connect Google'}).click();
    await expect(page).toHaveURL(/\/contact$/);
    expect(state.submissions).toEqual([
      {identifier:link.identifier,password:'wrong',oauthLinkToken:link.token},
      {identifier:link.identifier,password:'correct',oauthLinkToken:link.token},
    ]);
  });
}

test('cancel returns to password login without a linking token',async ({page}) => {
  const state=await setup(page);await page.goto('/login?next=/contact');
  await page.getByRole('button',{name:'Continue without connecting'}).click();
  await expect(page.getByRole('button',{name:'Log in',exact:true})).toBeEnabled();
  await page.getByLabel('Password',{exact:true}).fill('correct');
  await page.getByRole('button',{name:'Log in',exact:true}).click();
  await expect(page).toHaveURL(/\/contact$/);expect(state.cancelled).toBe(true);
  expect(state.submissions[0]).toEqual({identifier:link.identifier,password:'correct'});
});

test('two-factor callback resumes across refresh and start over cancels server state',async ({page}) => {
  const state=await setup(page,{pending:false,twoFactor:true});
  await page.goto('/login?error=oauth_two_factor_required&provider=discord');
  await expect(page.getByLabel('Verification code')).toBeVisible();
  await page.reload();await expect(page.getByLabel('Verification code')).toBeVisible();
  await page.getByRole('button',{name:'Start over'}).click();
  await expect(page.getByLabel('Password',{exact:true})).toBeVisible();expect(state.cancelled).toBe(true);
  await page.reload();await expect(page.getByLabel('Password',{exact:true})).toBeVisible();
});

test('password-confirmed linking continues through email verification after refresh',async ({page}) => {
  const state=await setup(page,{twoFactor:true});state.twoFactor=false;
  await page.goto('/login?next=/contact');
  await page.getByLabel('Password',{exact:true}).fill('correct');
  await page.getByRole('button',{name:'Sign in and connect Google'}).click();
  await expect(page.getByLabel('Verification code')).toBeVisible();
  await page.reload();await expect(page.getByLabel('Verification code')).toBeVisible();
  await page.getByLabel('Verification code').fill('123456');
  await page.getByRole('button',{name:'Verify and sign in'}).click();
  await expect(page).toHaveURL(/\/contact$/);
  expect(state.submissions[1]).toEqual({code:'123456'});
});

test('a failed context request does not lock normal password sign-in',async ({page}) => {
  const state=await setup(page,{pending:false,contextError:true});await page.goto('/login?next=/contact');
  await page.getByLabel('Email or Username').fill(link.identifier);
  await page.getByLabel('Password',{exact:true}).fill('correct');
  await page.getByRole('button',{name:'Log in',exact:true}).click();
  await expect(page).toHaveURL(/\/contact$/);expect(state.submissions[0]).not.toHaveProperty('oauthLinkToken');
});

test('an expired proposal explains how to restart without claiming a connection',async ({page}) => {
  await setup(page,{pending:false});await page.goto('/login?error=oauth_email_match_confirm_link&provider=google');
  await expect(page.locator('.auth-entry-alert').getByText('Connection request unavailable')).toBeVisible();
  await expect(page.getByRole('button',{name:'Try Google again'})).toBeVisible();
  await expect(page.getByRole('button',{name:'Log in',exact:true})).toBeEnabled();
});
