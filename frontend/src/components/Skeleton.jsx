// Grey placeholder shape shown while a page's first data is loading. It takes the size of the
// content that is coming, so the layout does not jump when the data arrives. Screen readers skip
// it; the loading region itself carries aria-busy and a status message instead.
export default function Skeleton({ width, height, round = false, inline = false, className = '' }) {
  const classes = ['skeleton', inline && 'skeleton--inline', round && 'skeleton--round', className]
    .filter(Boolean)
    .join(' ');
  return <span className={classes} style={{ width, height }} aria-hidden="true" />;
}
