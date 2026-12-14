// The Round Table determines the banner by identity, independent of display order.
export function bannerIndex(id: string) {
  let color = 0;
  for (const character of id) color = (color + character.charCodeAt(0)) % 4;
  return color;
}
// Event Journey shield pigments and lighter lettering for dark fields.
const pigments = [
  ['#7f4e2c', '#f0c699'],
  ['#813d40', '#ffb8aa'],
  ['#395565', '#b8e3ff'],
  ['#4e603b', '#ceeca1'],
];
export function pigment(id: string) {
  return pigments[bannerIndex(id)];
}
