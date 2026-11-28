const avatarStyles = ['adventurer', 'avataaars', 'big-smile', 'lorelei', 'notionists'];
export function randomAvatar(seed) {
  const style = avatarStyles[Math.floor(Math.random() * avatarStyles.length)];
  const safeSeed = encodeURIComponent(seed || Math.random().toString(36).slice(2));
  return `https://api.dicebear.com/9.x/${style}/svg?seed=${safeSeed}`;
}
