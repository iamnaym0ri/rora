import { expect, test } from '@playwright/test';
import { mockAuthenticatedApi, mockUnauthenticatedApi } from './helpers';

test('legacy signup secrets are removed, not migrated to a new persisted draft', async ({ page }) => {
  await mockUnauthenticatedApi(page);
  await page.addInitScript(() => {
    localStorage.setItem('rora:signup:register:draft-local:v1', JSON.stringify({ password:'SECRET DRAFT',signupToken:'SECRET TOKEN',updatedAt:Date.now() }));
    sessionStorage.setItem('rora:signup:register:draft:v1', JSON.stringify({ password:'SECRET DRAFT' }));
  });
  await page.goto('/register');
  expect(await page.evaluate(() => localStorage.getItem('rora:signup:register:draft-local:v1'))).toBeNull();
  expect(await page.evaluate(() => sessionStorage.getItem('rora:signup:register:draft:v1'))).toBeNull();
  await expect(page.locator('body')).not.toContainText('SECRET DRAFT');
});

test('pending deletion preserves public help and requires an explicit restore', async ({ page }) => {
  await mockAuthenticatedApi(page);
  let pending = true, restores = 0;
  await page.route('**/rora/main/legal/consent-status', route => route.fulfill({ json:{acceptedAll:true,pendingDeletion: pending ? {status:'pending',purge_after:'2099-01-01T00:00:00Z'} : null} }));
  await page.route('**/rora/main/account/deletion', route => {
    if(route.request().method()==='DELETE'){ pending=false;restores++; }
    return route.fulfill({json:{}});
  });
  await page.goto('/main/feed');
  await expect(page.getByRole('heading',{name:'Your account is scheduled for deletion'})).toBeVisible();
  expect(restores).toBe(0);
  await expect(page.locator('.main-shell-root')).toHaveCount(0);
  await page.getByRole('link',{name:'Help and requests',exact:true}).click();
  await page.getByRole('navigation',{name:'Contact us sections',exact:true}).getByRole('button',{name:/Remove an intimate image shared without consent/}).click();
  await expect(page.getByRole('heading',{name:'Remove an intimate image shared without consent'})).toBeVisible();
  expect(restores).toBe(0);
  await page.getByRole('button',{name:'Back',exact:true}).click();
  await page.getByRole('button',{name:'Restore my account'}).click();
  await expect(page.getByRole('heading',{name:'Your account is scheduled for deletion'})).toHaveCount(0);
  expect(restores).toBe(1);
});

test('failed legal status stays gated; submission carries the shown document hashes', async ({ page }) => {
  await mockAuthenticatedApi(page);
  let fail=true;
  await page.route('**/rora/main/legal/consent-status', route=>route.fulfill({status:fail?503:200,json:fail?{message:'Temporarily unavailable'}:{acceptedAll:false}}));
  let body:any;
  await page.route('**/rora/main/legal/accept', route=>{
    body=route.request().postDataJSON();
    return route.fulfill({status:409,json:{code:'legal_version_stale',message:'Reload and review the current documents.'}});
  });
  await page.goto('/main/feed');
  await expect(page.getByRole('dialog',{name:'Acceptance Required'})).toBeVisible();
  await expect(page.locator('.main-shell-root')).toHaveCount(0);
  fail=false;
  await page.getByRole('button',{name:'Retry',exact:true}).click();
  await page.getByRole('checkbox').check();
  await page.getByRole('button',{name:'Accept and Continue'}).click();
  await expect(page.getByText('Reload and review the current documents.')).toBeVisible();
  expect(body.acceptedTerms).toBe(true);expect(body.acceptedPrivacy).toBe(true);
  for(const kind of ['terms','privacy'])expect(body.shownLegal[kind].sha256).toMatch(/^[a-f0-9]{64}$/);
  await expect(page.locator('.main-shell-root')).toHaveCount(0);
});

test('scheduling deletion shows archive consequences and immediately opens recovery', async ({ page }) => {
  await mockAuthenticatedApi(page);
  let pending=false;
  await page.route('**/rora/main/legal/consent-status', route=>route.fulfill({json:{acceptedAll:true,pendingDeletion:pending?{status:'pending',purge_after:'2099-01-01T00:00:00Z'}:null}}));
  await page.route('**/rora/main/account/deletion', route=>{
    if(route.request().method()==='POST')pending=true;
    return route.fulfill({json:{holdDays:30,canDelete:true,blockers:[],willErase:[],willArchive:[{verseId:701,name:'Synthetic owned Verse',status:'active'}],pending:null}});
  });
  await page.goto('/settings');
  const danger=page.locator('#settings-danger');await danger.scrollIntoViewIfNeeded();
  await expect(danger).toContainText('Still-owned Verses will be archived');
  await expect(danger).toContainText('Signing in does not cancel deletion');
  await expect(danger.getByText('Force delete',{exact:true})).toHaveCount(0);
  await danger.getByRole('button',{name:'Delete account',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Schedule account deletion?'});
  await expect(dialog).toContainText('explicitly restore');
  await dialog.getByLabel('Confirm your password').fill('synthetic-password');
  await dialog.getByRole('button',{name:'Schedule deletion',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Your account is scheduled for deletion'})).toBeVisible();
  await expect(page.locator('.main-settings-shell')).toHaveCount(0);
});
