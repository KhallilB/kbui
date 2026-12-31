import {
  Button,
  ErrorSummary,
  FileInput,
  Form,
  FormActions,
  Heading,
  PageHeader,
  Select,
  Stack,
  Text,
} from "@kb.ui/react";
import { useId, useLayoutEffect, useRef, useState } from "react";

const columns = ["List", "Sale"];
const currencies = ["USD", "EUR"];
const options = (labels: string[]) => labels.map((label) => ({ value: label, label }));
type Mapping = { column: string; currency: string | null };
type Review = { draft: Mapping; saved: Mapping | null; failed: boolean };

function validMapping(value: Mapping | null) {
  return value && columns.includes(value.column) && currencies.includes(value.currency ?? "");
}

function restore(key: string): Review {
  try {
    const state = JSON.parse(sessionStorage.getItem(key) ?? "null");
    if (
      state &&
      (validMapping(state.draft) ||
        (state.draft?.currency === null && columns.includes(state.draft.column))) &&
      (state.saved === null || validMapping(state.saved)) &&
      typeof state.failed === "boolean"
    )
      return state;
  } catch {
    // Keep the sample usable when the browser blocks storage.
  }
  return { draft: { column: "List", currency: null }, saved: null, failed: false };
}

export function ImportReview({ storageKey = "kbui-catalog-prices" }: { storageKey?: string }) {
  const id = useId();
  const [review, setReview] = useState(() => restore(storageKey));
  const { draft, saved, failed } = review;
  const [file, setFile] = useState("catalog-prices.csv");
  const [fileError, setFileError] = useState("");
  const [showErrors, setShowErrors] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const result = useRef<HTMLParagraphElement>(null);
  const focus = useRef<"summary" | "result" | "retry" | null>(null);
  const summary = useRef<HTMLDivElement>(null);
  const submit = useRef<HTMLButtonElement>(null);
  const missingCurrency = showErrors && !draft.currency ? "Choose a currency." : "";
  const missingFile = showErrors && !file ? "Choose a CSV file." : "";
  const currencyLabel = draft.currency ?? "currency missing";
  const unchanged = saved?.column === draft.column && saved.currency === draft.currency;

  useLayoutEffect(() => {
    if (focus.current === "summary") summary.current?.focus();
    if (focus.current === "result") result.current?.focus();
    if (focus.current === "retry") submit.current?.focus();
    focus.current = null;
  });

  function persist(next: Review) {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(next));
      setStorageError(false);
      setReview(next);
    } catch {
      setStorageError(true);
      setReview({ ...next, saved, failed: true });
      if (focus.current) focus.current = "retry";
    }
  }

  function edit(change: Partial<Mapping>) {
    persist({ draft: { ...draft, ...change }, saved, failed: false });
  }

  function save(simulateFailure: boolean) {
    if (unchanged) return;
    if (!draft.currency || !file) {
      if (showErrors) summary.current?.focus();
      else focus.current = "summary";
      setShowErrors(true);
      return;
    }
    focus.current = simulateFailure ? "retry" : "result";
    persist({ draft, saved: simulateFailure ? saved : draft, failed: simulateFailure });
  }

  return (
    <Form
      aria-label="Catalog prices"
      header={
        <PageHeader
          title="Import catalog prices"
          description="Map a sample price column and supply the missing currency. Only the mapping and draft stay in this tab after refresh."
        />
      }
      onSubmit={(event) => {
        event.preventDefault();
        save(false);
      }}
    >
      <ErrorSummary
        ref={summary}
        items={[
          ...(missingFile ? [{ href: `#${id}-file`, label: missingFile }] : []),
          ...(missingCurrency ? [{ href: `#${id}-currency`, label: missingCurrency }] : []),
        ]}
      />
      <FileInput
        id={`${id}-file`}
        label="Price list"
        description="Use the sample or select a CSV name. The preview always uses sample rows. No file contents are read or uploaded."
        accept=".csv"
        multiple={false}
        chooseLabel="Choose file"
        items={file ? [{ id: "prices", name: file }] : []}
        onFiles={([next]) => {
          if (!next?.name.toLowerCase().endsWith(".csv")) {
            setFileError("File skipped. Choose a CSV file.");
            return;
          }
          setFile(next.name);
          setFileError("");
        }}
        onRemove={() => {
          setFile("");
          setFileError("");
        }}
        error={fileError || missingFile}
      />
      <Select
        label="Price column"
        value={draft.column}
        options={options(columns)}
        onValueChange={(column) => column && edit({ column })}
      />
      <Select
        id={`${id}-currency`}
        label="Currency"
        value={draft.currency}
        options={options(currencies)}
        onValueChange={(currency) => edit({ currency })}
        error={missingCurrency}
      />
      <Stack gap="sm">
        <Heading level={2} size="sm">
          Sample preview
        </Heading>
        <Text>
          Notebook · {draft.column === "List" ? "6.00" : "4.50"} {currencyLabel}
        </Text>
        <Text>
          Pen · {draft.column === "List" ? "2.00" : "1.50"} {currencyLabel}
        </Text>
        <Text ref={result} tabIndex={-1} role="status" aria-label="Last saved mapping">
          Last saved mapping · {saved ? `${saved.column} · ${saved.currency}` : "None"}
        </Text>
      </Stack>
      {storageError ? (
        <Text role="alert">
          Tab storage failed. Changes may be lost on refresh. Allow storage and retry.
        </Text>
      ) : failed ? (
        <Text role="alert">
          Simulated save failed. The last saved mapping is unchanged. Retry to save your edits.
        </Text>
      ) : null}
      <FormActions divider>
        <Button ref={submit} type="submit" disabled={unchanged}>
          {failed ? "Retry save" : "Save mapping"}
        </Button>
        <Button type="button" variant="secondary" disabled={unchanged} onClick={() => save(true)}>
          Simulate failed save
        </Button>
      </FormActions>
    </Form>
  );
}
