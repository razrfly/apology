# Campaign supporter privacy

A verified email establishes account access. Display names are self-selected and may be pseudonyms. New forms start with a blank name, show the proposed name on the public signing button and offer **Keep my name private**. Missing visibility falls back to private storage. A repeat submission returns the existing signature without changing the name or visibility.

The latest 50 public names appear on the wall. Private support and names hidden by staff count toward the goal and the exact aggregate, even at one. Totals update live, so viewers may infer when someone signed. Signing is limited to one success per account every 30 seconds across campaigns. Withdrawal is always available on an open campaign. The isolated development playground skips the cooldown.

## Name reports

Before opening, assign a person to monitor info@apolojee.com and verify that the report link opens a message with the correct reference. Reports can include personal information. Keep them out of public issues and logs.

1. Review the report for impersonation, harassment or exposed contact details. Locate the name on the reported campaign or check the current entry by its reference in a trusted running application console. Check the campaign and name before acting. A reference identifies a signature and grants no permissions.
2. For a substantiated report, use the same console on the running app. Enter only the validated UUID from the subject. Replace the placeholder in the example.

   ~~~elixir
   ref = "report-uuid"
   Apology.Repo.get_by!(Apology.Campaigns.Signature, [report_ref: ref], log: false)
   |> Map.take([:initiative_id, :display_name, :name_hidden_at])

   Apology.Campaigns.Support.hide_name(ref)
   ~~~

3. Confirm the name disappears on a second connected page and the total stays unchanged. The command erases the public name and records when it was hidden. The signer sees a staff notice and can withdraw. A missing or already handled reference returns an error. Never remove a signature solely to hide its name.
4. Record the disposition privately and escalate repeated abuse to the assigned operator. Hiding applies to that signature only. It does not ban the account or prevent a later new signature.

## Deletion

Deleting a local account cascades to its signatures. Verify the total and wall after refreshing. Open pages recheck within 30 seconds. Revoking a Clerk session or deleting only a provider record does not delete a local account. Include local deletion in the authorized account-erasure process.

See [local campaign checks](screen-lab.md#dario-campaign) and [Clerk Development checks](account-tests.md#campaign-beta-check). Keep the public gates closed until release sign-off.
