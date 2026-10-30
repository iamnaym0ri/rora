// signup-gates-2026-10-29.1: presentation only; the server decides eligibility.
export const COUNTRY_UNAVAILABLE = "Rora isn't available in your country yet.";
export const REGION_REQUIRES_ADULT = "Rora isn't available to people under 18 in your state yet.";

export function signupGateFailure(error) {
  const status = error?.response?.status, code = error?.response?.data?.code;
  if (status === 403 && ['country_not_available', 'region_requires_adult'].includes(code)) return code;
  return status === 428 && code === 'region_required' ? code : null;
}

export function signupCountryUnavailable(payload) {
  return payload?.available === false && payload?.code === 'country_not_available';
}

export function birthdayAlreadyCompleted(error) {
  return error?.response?.status === 409 && error.response.data?.code === 'birthday_locked'
    && error.response.data?.birthdayRequired === false;
}

// Options are not the server's gated-state list. Never decide an age/state rule here.
export const US_REGIONS = Object.freeze([
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
  ['AS', 'American Samoa'], ['GU', 'Guam'], ['MP', 'Northern Mariana Islands'], ['PR', 'Puerto Rico'], ['VI', 'U.S. Virgin Islands'],
].map(pair => Object.freeze(pair)));
