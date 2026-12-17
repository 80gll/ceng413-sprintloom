# CENG413 feature coverage

The course slides group requirements by number range. The individual checks below are our interpretation of those groups.

| Range | Screen | Observable checks |
| --- | --- | --- |
| FR-01–04 | Projects and Epics | Create a project, edit it, archive or restore it, and manage epics with priority. |
| FR-05–08 | Requirements | Create a functional requirement under an epic, edit acceptance criteria, search or filter, and open linked cases. |
| FR-09–13 | Test cases | Link a case to a requirement, edit it, record actions and expected results, reorder steps, and copy the case without copying results. |
| FR-14–17 | Sprints | Create a dated sprint, add a requirement, remove it to the backlog, and progress through Planned, Active and Closed. |
| FR-18–24 | Sprint board and Run history | Run a case, record step outcomes, add notes, derive case status, calculate requirement status, refresh the board and inspect earlier runs. |

## Verification

In the railway example Sprint 01 starts with six requirements. Three are verified, two are waiting and one has failed. Download a ticket starts in Waiting. Set step one to Passed and step two to Failed. The board should show one waiting, two failed and three verified. Repeat with both steps passed to see one waiting, one failed and four verified. Open Run history to inspect the old failed steps.

The automated checks in test/domain.test.js cover status rules, version invalidation, copying, permissions, validation and closing a sprint. The service tests use real database operations, a request harness and independent role keys. The Docker job checks the actual HTTP endpoints and sample creation.
