import {
  Form,
  ActionPanel,
  Action,
  showToast,
  Toast,
  popToRoot,
  LaunchProps,
} from "@raycast/api";
import { useState } from "react";
import { useProjects } from "./hooks/useProjects";
import { basename } from "path";

interface AddProjectFormValues {
  path: string[];
  name: string;
}

/**
 * Form for adding a new project.
 *
 * ★ Insight ─────────────────────────────────────
 * - Uses Raycast's Form.FilePicker with directory selection
 * - Auto-generates a display name from the directory name
 * - Validates that the path is not already added
 * ─────────────────────────────────────────────────
 */
export default function AddProjectCommand(
  props: LaunchProps<{ launchContext?: { fromDropdown?: boolean } }>,
) {
  const { projects, addProject } = useProjects();
  const [pathError, setPathError] = useState<string | undefined>();

  const handleSubmit = async (values: AddProjectFormValues) => {
    const path = values.path[0];

    if (!path) {
      setPathError("Please select a directory");
      return;
    }

    // Check if already exists
    if (projects.some((p) => p.path === path)) {
      setPathError("This project is already added");
      return;
    }

    const name = values.name.trim() || basename(path);

    await addProject(path, name);

    await showToast({
      style: Toast.Style.Success,
      title: "Project added",
      message: name,
    });

    await popToRoot();
  };

  return (
    <Form
      actions={
        <ActionPanel>
          <Action.SubmitForm title="Add Project" onSubmit={handleSubmit} />
        </ActionPanel>
      }
    >
      <Form.FilePicker
        id="path"
        title="Project Directory"
        allowMultipleSelection={false}
        canChooseDirectories
        canChooseFiles={false}
        error={pathError}
        onChange={() => setPathError(undefined)}
      />
      <Form.TextField
        id="name"
        title="Display Name"
        placeholder="Optional - defaults to directory name"
        info="A friendly name to identify this project in the dropdown"
      />
      <Form.Description
        title="Note"
        text="Select the root directory of your monorepo (where package.json or pnpm-workspace.yaml is located)."
      />
    </Form>
  );
}
