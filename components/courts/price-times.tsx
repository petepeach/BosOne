import "./price-times.css";

/** Each time beside its price. The unit comes after the list, once. */
export function PriceTimes({ times }: { times: { when: string; price: string }[] }) {
  return (
    <ul className="price-times">
      {times.map(({ when, price }) => (
        <li key={when}>
          <span>{when}</span> <b>{price}</b>
        </li>
      ))}
    </ul>
  );
}
