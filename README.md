# Full Authority

An open-world 3D game that runs in the browser. You run a whole (made-up) country. It was called Deadly Descent before.

You start on foot at your own mansion on a hill, with four cars in the garage and a private airfield behind the house. Drive down to a two-way highway, a mountain pass, a lake, a town and an international airport. Break the speed limit near a patrol and the police come after you. You can get out anywhere, but you can only drive your own cars, and fly your own helicopter and plane.

Play it: https://deadly-descent.vercel.app

## Controls

| Key | On foot | Car | Helicopter | Plane |
|---|---|---|---|---|
| W A S D | Walk | Drive | Fly and turn | W/S throttle |
| Arrow keys | Walk | Drive | Fly and turn | Pitch and roll |
| Space | Jump | Handbrake | Up | |
| Shift | Run | Boost | Down | |
| Q / E | | | Slide sideways | Rudder |
| B | | Brake | | Wheel brakes |
| F | Get in | Get out | Get out | Get out |

C changes the camera, M opens the map, R recovers the car, P pauses, H is the horn and K shows the controls. Touch controls appear on phones and tablets.

## Development

```
npm install
npm run dev
npm run lint
npm test
npm run build
```

The game is plain JavaScript with Three.js and React. The code is in `src/open`; `src/open/CONTRACTS.md` explains how the parts fit together.

## Credits

3D models, people and libraries are credited in `public/credits*.txt` and in the game under Credits.
