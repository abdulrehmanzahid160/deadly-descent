// One list of controls, used by the menu and by the first-time hints.
export const CONTROLS = [
  { mode: 'foot', title: 'On foot', keys: [[['W', 'A', 'S', 'D'], 'Walk'], [['Shift'], 'Run'], [['Space'], 'Jump'], [['F'], 'Get in, or go inside'], [['U'], 'Send me a ride'], [['J'], 'Call your plane'], [['T'], 'Rides and security']] },
  { mode: 'car', title: 'Car', keys: [[['W', 'A', 'S', 'D'], 'Drive'], [['Space'], 'Handbrake'], [['Shift'], 'Boost'], [['C'], 'Camera'], [['H'], 'Horn, or siren in a state car'], [['R'], 'Reset the car'], [['F'], 'Get out'], [['G'], 'Escort'], [['T'], 'Take me there'], [['V'], 'Front or back seat (with escort)']] },
  { mode: 'tank', title: 'Tank', keys: [[['W', 'S'], 'Forward, back'], [['A', 'D'], 'Turn'], [['Mouse'], 'Aim the gun'], [['Click'], 'Fire (Space works too)'], [['C'], 'Gun sight'], [['F'], 'Get out']] },
  { mode: 'boat', title: 'Speedboat', keys: [[['W', 'S'], 'Faster, slower or back'], [['A', 'D'], 'Steer'], [['Shift'], 'Boost'], [['C'], 'Camera'], [['R'], 'Back to its jetty'], [['F'], 'Get out, at a jetty or a beach']] },
  { mode: 'heli', title: 'Helicopter', keys: [[['Space'], 'Up'], [['Shift'], 'Down'], [['W', 'S'], 'Forward, back'], [['A', 'D'], 'Turn'], [['Q', 'E'], 'Slide'], [['F'], 'Get out, or jump'], [['G'], 'Escort'], [['L'], 'Land for me']] },
  { mode: 'plane', title: 'Plane', keys: [[['W', 'S'], 'Speed up, slow down'], [['\u2191', '\u2193'], 'Pitch'], [['\u2190', '\u2192'], 'Roll'], [['Q', 'E'], 'Rudder'], [['B'], 'Brake'], [['F'], 'Get out, or jump'], [['Space'], 'Fire missile (fighter)'], [['X'], 'Find enemy jets, flares'], [['G'], 'Escort'], [['L'], 'Land for me']] },
]
export const ALWAYS = [[['M'], 'Map'], [['P'], 'Pause'], [['K'], 'Show or hide this list']]

// Touch: what each button sends. Values are 0..1; the sticks send part values.
export const STICKS = {
  foot: { label: 'Walk. Push to the edge to run', run: true, up: 'forward', down: 'back', left: 'left', right: 'right' },
  heli: { label: 'Fly and turn', up: 'forward', down: 'back', left: 'left', right: 'right' },
  // The game reads pitch from the arrow names (its 'up' and 'down' are the helicopter's lift). Pulling back climbs, like a real stick.
  plane: { label: 'Pull back to climb', up: 'arrowUp', down: 'arrowDown', left: 'left', right: 'right' },
}
export const TOUCH_NAMES = ['forward', 'back', 'left', 'right', 'up', 'down', 'arrowUp', 'arrowDown', 'run', 'jump', 'use', 'handbrake', 'boost', 'camera', 'brake']
export const BUTTONS = {
  foot: [['jump', 'Jump', 'main', 'jump']],
  car: [['boost', 'Boost', 'small', 'boost'], ['handbrake', 'Drift', 'small', 'drift'], ['back', 'Brake', 'pedal', 'pedal'], ['forward', 'Gas', 'pedal is-main', 'pedal']],
  boat: [['boost', 'Boost', 'small', 'boost'], ['back', 'Slow', 'pedal', 'pedal'], ['forward', 'Gas', 'pedal is-main', 'pedal']],
  heli: [['down', 'Down', '', 'down'], ['up', 'Up', 'main', 'up']],
  plane: [['brake', 'Brake', 'small', 'drift'], ['back', 'Slow', '', 'minus'], ['forward', 'Power', 'main', 'plus']],
}
