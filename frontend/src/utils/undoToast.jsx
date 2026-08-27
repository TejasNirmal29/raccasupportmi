import React from "react";
import { Button } from "antd";

const DEFAULT_DURATION = 10;

/** Bound from NotificationProvider (antd notification API). */
let undoApi = null;

export function bindUndoNotificationApi(api) {
  undoApi = api || null;
}

/**
 * Deep-clone form/line snapshots for undo restore.
 */
export function cloneSnapshot(value) {
  if (value == null) return value;
  try {
    return structuredClone(value);
  } catch {
    try {
      return JSON.parse(JSON.stringify(value));
    } catch {
      if (Array.isArray(value)) return [...value];
      if (typeof value === "object") return { ...value };
      return value;
    }
  }
}

/**
 * Show a bottom undo snackbar (notification). Same `key` replaces the previous one.
 */
export function showUndo({
  key = "app-undo",
  content,
  duration = DEFAULT_DURATION,
  onUndo,
  undoLabel = "Undo",
}) {
  if (!undoApi) {
    console.warn(
      "[undo] Notification API not ready — wrap the app in NotificationProvider",
    );
    return () => {};
  }

  undoApi.destroy(key);

  let undone = false;
  const runUndo = () => {
    if (undone) return;
    undone = true;
    undoApi.destroy(key);
    try {
      onUndo?.();
    } catch (err) {
      console.error("[undo] restore failed:", err);
      undoApi.error({
        key: `${key}-error`,
        message: "Could not undo that change",
        placement: "bottom",
        duration: 4,
      });
    }
  };

  undoApi.open({
    key,
    placement: "bottom",
    duration,
    className: "app-undo-toast",
    style: {
      width: "min(480px, calc(100vw - 32px))",
      marginBottom: 16,
    },
    message: (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
          width: "100%",
        }}
      >
        <span style={{ flex: 1, minWidth: 0, fontWeight: 500 }}>{content}</span>
        <Button
          type="primary"
          size="small"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            runUndo();
          }}
          style={{
            flexShrink: 0,
            background: "#701a40",
            borderColor: "#701a40",
            fontWeight: 600,
          }}
        >
          {undoLabel}
        </Button>
      </div>
    ),
    description: null,
    closable: true,
  });

  return runUndo;
}

/** Short label for a quote line (first description line). */
export function quoteLineLabel(item, fallback = "Product line") {
  const raw =
    typeof item?.description === "string" ? item.description.trim() : "";
  if (!raw) return fallback;
  const first = raw.split(/\r?\n/)[0]?.trim() || fallback;
  return first.length > 48 ? `${first.slice(0, 48)}…` : first;
}
