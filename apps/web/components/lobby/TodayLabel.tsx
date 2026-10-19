"use client";

import { useEffect, useState } from "react";
import { fetchTodayChallenge } from "../../lib/arena-api";
import { formatDay, utcDay } from "../../lib/scores";

/** The server's UTC challenge date, rendered after mount so server and client markup match. */
export function TodayLabel() {
  const [label, setLabel] = useState("today");
  useEffect(() => {
    void fetchTodayChallenge()
      .then((challenge) => setLabel(formatDay(challenge.day)))
      .catch(() => setLabel(formatDay(utcDay())));
  }, []);
  return <>{label}</>;
}
