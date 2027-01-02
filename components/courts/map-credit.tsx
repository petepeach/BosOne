/** The positions of the courts come from open map data. Both sources ask for their name, and the first also for its licence. */
export function MapCredit() {
  return (
    <p className="map-credit">
      พิกัดสนามจาก{" "}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
        © OpenStreetMap contributors (ODbL)<span className="sr-only"> (เปิดแท็บใหม่)</span>
      </a>{" "}
      และ{" "}
      <a href="https://docs.overturemaps.org/attribution/" target="_blank" rel="noopener noreferrer">
        Overture Maps Foundation<span className="sr-only"> (เปิดแท็บใหม่)</span>
      </a>
    </p>
  );
}
