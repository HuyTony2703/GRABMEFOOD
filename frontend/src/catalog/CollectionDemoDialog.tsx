import { useId, useRef, useState } from "react";
import type { Locale } from "./catalogPage";

export function CollectionDemoDialog({ locale, kind }: { locale: Locale; kind: "restaurant" | "dish" }) {
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const [selection, setSelection] = useState("");
  const en = locale === "en";
  const names = kind === "restaurant"
    ? en ? ["Restaurants near campus", "Weekend restaurants"] : ["Quán gần trường", "Quán cuối tuần"]
    : en ? ["Dishes to try", "Weekend dishes"] : ["Món muốn thử", "Món cuối tuần"];

  return <div className="collection-demo">
    <button type="button" ref={opener} onClick={() => {
      setSelection("");
      dialog.current?.showModal();
      first.current?.focus();
    }}>{en ? "Choose a collection (demo)" : "Chọn bộ sưu tập (demo)"}</button>
    <dialog ref={dialog} aria-labelledby={`${id}-title`} aria-describedby={`${id}-note`}
      onClose={() => opener.current?.focus()}
      onKeyDown={event => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          "input:checked, button:not(:disabled)",
        ));
        if (!selection && first.current) controls.unshift(first.current);
        const start = controls[0], end = controls.at(-1);
        // Treat the radio group as one Tab stop even before a choice is made.
        if (event.target instanceof HTMLInputElement && !event.shiftKey) {
          event.preventDefault();
          controls.find(control => control instanceof HTMLButtonElement)?.focus();
          return;
        }
        if (event.shiftKey && event.target === start && end) {
          event.preventDefault();
          end.focus();
        } else if (!event.shiftKey && event.target === end && start) {
          event.preventDefault();
          start.focus();
        }
      }}>
      <h2 id={`${id}-title`}>{en ? "Choose one collection" : "Chọn một bộ sưu tập"}</h2>
      <p id={`${id}-note`}>{en ? "Demo only. Nothing will be saved." : "Chỉ minh họa. Không lưu dữ liệu."}</p>
      <form method="dialog" onSubmit={event => {
        if (!selection) event.preventDefault();
      }}>
        <fieldset>
          <legend>{en ? "Demo collections" : "Bộ sưu tập demo"}</legend>
          {names.map((name, index) => <label key={name}>
            <input type="radio" name={`${id}-collection`} value={name} checked={selection === name}
              ref={index === 0 ? first : undefined} onChange={() => setSelection(name)} />
            {name}
          </label>)}
        </fieldset>
        <div className="collection-demo__actions">
          <button type="button" onClick={() => dialog.current?.close()}>{en ? "Cancel" : "Hủy"}</button>
          <button type="submit" disabled={!selection}>{en ? "Confirm demo selection" : "Xác nhận lựa chọn demo"}</button>
        </div>
      </form>
    </dialog>
  </div>;
}
