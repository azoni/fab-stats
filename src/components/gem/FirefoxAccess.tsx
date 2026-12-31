/**
 * Firefox lets an extension onto a new website when it is installed, but not when it is updated.
 * So whoever had ours before version 2.6 has to allow this site once.
 */
export function FirefoxAccess() {
  return (
    <>
      Firefox then asks for your OK before it works on this site, too: click the puzzle piece beside the address bar,
      then the gear beside FaB Stats, and choose{" "}
      <strong className="text-fab-text">&quot;Always Allow on www.fabstats.net&quot;</strong>. Then reload this page.
    </>
  );
}
