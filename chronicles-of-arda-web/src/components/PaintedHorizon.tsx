"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const plates = [
  { title: "Tirion upon Túna", image: "tirion" },
  { title: "The Two Trees of Valinor", image: "valinor" },
  { title: "The Hidden City of Gondolin", image: "gondolin" },
  { title: "The Forests of Doriath", image: "doriath" },
];

export function PaintedHorizon() {
  const [index, setIndex] = useState(0);
  function move(step: number) {
    setIndex((previous) => (previous + step + plates.length) % plates.length);
  }

  return (
    <>
      <div className="horizon" aria-hidden="true">
        {plates.map((plate, i) => (
          <img
            key={plate.image}
            src={`/images/plates/${plate.image}.jpg`}
            alt=""
            fetchPriority={i === 0 ? "high" : "low"}
            className={i === index ? "is-current" : ""}
          />
        ))}
      </div>
      <div className="plate-controls" role="group" aria-label="Illustrated landscapes">
        <div aria-live="polite" aria-atomic="true" className="text-right">
          <div className="plate-index">Plate 0{index + 1} <span /> 0{plates.length}</div>
          <div key={index} className="font-book animate-fade-up text-lg italic text-[#f6ebd5] sm:text-xl">
            {plates[index].title}
          </div>
        </div>
        <button type="button" onClick={() => move(-1)} aria-label="Previous landscape"><ChevronLeft /></button>
        <button type="button" onClick={() => move(1)} aria-label="Next landscape"><ChevronRight /></button>
      </div>
    </>
  );
}
