"use client";

import { useEffect } from "react";
import { markMessageReadAction } from "../../actions";

export function MessageReadMarker({
  messageId,
  read,
}: {
  messageId: string;
  read: boolean;
}) {
  useEffect(() => {
    if (!read) void markMessageReadAction(messageId);
  }, [messageId, read]);

  return null;
}
