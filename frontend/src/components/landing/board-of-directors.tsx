// src/components/landing/board-of-directors.tsx

import { fetchBoardMembersAndLayouts } from "@/lib/bod";
import BoardOfDirectorsClient from "./BoardOfDirectorsClient";

export default async function BoardOfDirectors() {
  const { directors, representatives, bodLayout, repsLayout } =
    await fetchBoardMembersAndLayouts();

  return (
    <BoardOfDirectorsClient
      initialDirectors={directors}
      initialRepresentatives={representatives}
      initialBodLayout={bodLayout}
      initialRepsLayout={repsLayout}
    />
  );
}
