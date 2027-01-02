// Is this a phone or a tablet? Decided once, before anything loads: phones get lighter models, smaller pictures and fewer things on the road.
// ?phone=1 and ?phone=0 in the address decide it by hand (tests, or a tablet with a fast chip).
const asked = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('phone')

/** iPads call themselves a Mac, so a screen that only takes fingers counts as well; a laptop with a touch screen still has a mouse or touchpad. */
export const isPhone = (agent, fingersOnly) => /Android|iPhone|iPad|iPod|Mobile/i.test(agent) || fingersOnly

export const PHONE = asked ? asked === '1' : typeof matchMedia !== 'undefined' && typeof navigator !== 'undefined' && isPhone(navigator.userAgent || '', matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)

/** Where the models are: phones have their own light copies (made by scripts/lite-models.mjs). */
export const MODELS = PHONE ? 'models-lite' : 'models'
