"use client";

import { ReactNode, useState } from "react";

import { fr } from "@codegouvfr/react-dsfr";
import Alert from "@codegouvfr/react-dsfr/Alert";
import Badge from "@codegouvfr/react-dsfr/Badge";
import Button from "@codegouvfr/react-dsfr/Button";
import Checkbox from "@codegouvfr/react-dsfr/Checkbox";
import { Table } from "@codegouvfr/react-dsfr/Table";
import { format, isAfter } from "date-fns";
import { fr as frLocale } from "date-fns/locale";
import Image from "next/image";

import {
  safeMergeMembers,
  safePreviewMemberMerge,
} from "@/app/api/admin/actions/mergeMembers";
import { MemberCard } from "@/components/MemberPage/MemberCard";
import MemberSelect from "@/components/MemberSelect";
import { routes } from "@/lib/routes";
import { memberSchemaType } from "@/models/member";
import {
  MEMBER_MERGE_FIELD_LABELS,
  MEMBER_MERGE_FIELDS,
  MEMBER_MERGE_LABELS,
  MemberMergeChoices,
  MemberMergeCounts,
  MemberMergeField,
  MemberMergeProfile,
  MemberMergeResult,
  MemberMergeSide,
  MemberMergeSource,
  defaultMemberMergeChoices,
  memberMergeFieldDiffers,
  memberMergeFieldText,
  mergedMemberProfile,
} from "@/models/memberMerge";

type MemberOption = { uuid: string; username: string; fullname: string };

type MergeDone = MemberMergeResult & { photoCopyFailed: boolean };

const formatDate = (date: Date | null) =>
  date ? format(new Date(date), "d MMMM yyyy", { locale: frLocale }) : "aucune";

const muted = {
  color: fr.colors.decisions.text.mention.grey.default,
};

// Champs affichés sous la carte de la fiche (les autres sont dans la carte).
const DETAIL_FIELDS: MemberMergeField[] = [
  "primary_email",
  "secondary_email",
  "communication_email",
  "link",
  "github",
  "legal_status",
  "average_nb_of_days",
  "gender",
  "member_type",
];
const CARD_FIELDS: MemberMergeField[] = [
  "photo",
  "domaine",
  "role",
  "competences",
  "workplace",
];

function FromAbsorbed({ username }: { username: string }) {
  return (
    <Badge
      small
      noIcon
      severity="info"
      as="span"
      className={fr.cx("fr-ml-1w")}
      style={{ verticalAlign: "middle" }}
    >
      {username}
    </Badge>
  );
}

function FieldValue({
  profile,
  field,
}: {
  profile: MemberMergeProfile;
  field: MemberMergeField;
}) {
  if (field === "photo" && profile.photo_url) {
    return (
      <Image
        unoptimized
        src={profile.photo_url}
        alt="Photo de profil"
        width={64}
        height={64}
        style={{ borderRadius: "50%", objectFit: "cover" }}
      />
    );
  }
  const text = memberMergeFieldText(profile, field);
  if (text === null) {
    return <em style={muted}>{field === "photo" ? "Aucune photo" : "Vide"}</em>;
  }
  return (
    <span style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>
      {text}
    </span>
  );
}

function FieldOption({
  field,
  source,
  checked,
  onChange,
  children,
}: {
  field: MemberMergeField;
  source: MemberMergeSource;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  const id = `merge-${field}-${source}`;
  return (
    <div
      className={fr.cx("fr-radio-group", "fr-p-1w")}
      style={{
        border: checked
          ? `2px solid ${fr.colors.decisions.border.actionHigh.blueFrance.default}`
          : `1px solid ${fr.colors.decisions.border.default.grey.default}`,
        background: checked
          ? fr.colors.decisions.background.alt.blueFrance.default
          : undefined,
        margin: checked ? 0 : 1,
      }}
    >
      <input
        type="radio"
        id={id}
        name={`merge-${field}`}
        checked={checked}
        onChange={onChange}
      />
      <label className={fr.cx("fr-label")} htmlFor={id}>
        {children}
      </label>
    </div>
  );
}

function SideHeader({ title, side }: { title: string; side: MemberMergeSide }) {
  return (
    <>
      <a
        href={routes.communityMember({ username: side.username })}
        target="_blank"
        rel="noreferrer"
      >
        {side.username}
      </a>
      <span
        className={fr.cx("fr-text--xs", "fr-mb-0")}
        style={{ display: "block", fontWeight: 400 }}
      >
        {title} · fin de la dernière mission :{" "}
        {formatDate(side.last_mission_end)}
      </span>
    </>
  );
}

function FieldsComparison({
  preview,
  choices,
  setChoices,
}: {
  preview: MemberMergeResult;
  choices: MemberMergeChoices;
  setChoices: (choices: MemberMergeChoices) => void;
}) {
  const { keep, absorbed } = preview;
  const differs = (field: MemberMergeField) =>
    memberMergeFieldDiffers(keep.profile, absorbed.profile, field);
  const differing = MEMBER_MERGE_FIELDS.filter(differs);
  // Vide des deux côtés : rien à montrer.
  const rows = MEMBER_MERGE_FIELDS.filter(
    (field) =>
      differs(field) || memberMergeFieldText(keep.profile, field) !== null,
  );
  const fromAbsorbed = differing.filter((f) => choices[f] === "absorbed");
  const setAll = (source: MemberMergeSource) =>
    setChoices(Object.fromEntries(differing.map((f) => [f, source])));
  const plural = differing.length > 1 ? "s" : "";

  return (
    <div className={fr.cx("fr-mt-6w")}>
      <div
        className={fr.cx("fr-grid-row", "fr-grid-row--bottom", "fr-mb-2w")}
        style={{ gap: "1rem", justifyContent: "space-between" }}
      >
        <div>
          <h2 className={fr.cx("fr-h4", "fr-mb-1v")}>
            Comparer et choisir les champs
          </h2>
          <p className={fr.cx("fr-text--sm", "fr-mb-0")}>
            {differing.length
              ? `${differing.length} champ${plural} différent${plural} · ${
                  fromAbsorbed.length || "aucun"
                } repris de ${absorbed.username}, le reste vient de ${keep.username}.`
              : "Les deux fiches ont les mêmes valeurs : rien à choisir."}
          </p>
        </div>
        {differing.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
            <Button
              priority="secondary"
              size="small"
              onClick={() => setAll("keep")}
            >
              Tout prendre de {keep.username}
            </Button>
            <Button
              priority="secondary"
              size="small"
              onClick={() => setAll("absorbed")}
            >
              Tout prendre de {absorbed.username}
            </Button>
          </div>
        )}
      </div>
      <Table
        bordered
        fixed
        className={fr.cx("fr-mb-1w")}
        headers={[
          "Champ",
          <SideHeader key="keep" title="Fiche gardée" side={keep} />,
          <SideHeader
            key="absorbed"
            title="Fiche absorbée puis supprimée"
            side={absorbed}
          />,
        ]}
        data={rows.map((field) => {
          const label = MEMBER_MERGE_FIELD_LABELS[field];
          if (!differs(field)) {
            return [
              <>
                {label}
                <br />
                <Badge small noIcon as="span">
                  Identique
                </Badge>
              </>,
              <span key="keep" style={muted}>
                <FieldValue profile={keep.profile} field={field} />
              </span>,
              <span key="absorbed" style={muted}>
                <FieldValue profile={absorbed.profile} field={field} />
              </span>,
            ];
          }
          const pick = (source: MemberMergeSource) => () =>
            setChoices({ ...choices, [field]: source });
          return [
            label,
            <FieldOption
              key="keep"
              field={field}
              source="keep"
              checked={choices[field] !== "absorbed"}
              onChange={pick("keep")}
            >
              <FieldValue profile={keep.profile} field={field} />
            </FieldOption>,
            <FieldOption
              key="absorbed"
              field={field}
              source="absorbed"
              checked={choices[field] === "absorbed"}
              onChange={pick("absorbed")}
            >
              <FieldValue profile={absorbed.profile} field={field} />
            </FieldOption>,
          ];
        })}
      />
      <p className={fr.cx("fr-text--xs")} style={muted}>
        Par défaut, la valeur de la fiche gardée est choisie, sauf quand elle
        est vide et que l&apos;autre fiche est remplie.
      </p>
    </div>
  );
}

function AttachmentsTable({ preview }: { preview: MemberMergeResult }) {
  const { keep, absorbed, before, after } = preview;
  const keys = (
    Object.keys(MEMBER_MERGE_LABELS) as (keyof MemberMergeCounts)[]
  ).filter((key) => before.keep[key] || before.absorbed[key] || after[key]);
  return (
    <div className={fr.cx("fr-mt-6w")}>
      <h2 className={fr.cx("fr-h4", "fr-mb-1v")}>
        Ce qui est réuni automatiquement
      </h2>
      <p className={fr.cx("fr-text--sm")}>
        Pas de choix ici : tout passe sur {keep.username}. Une équipe, une étape
        ou une formation présente sur les deux fiches n&apos;est gardée
        qu&apos;une fois ; un seul compte Tchap, celui de la fiche gardée
        s&apos;il y en a un.
      </p>
      {keys.length ? (
        <Table
          bordered
          headers={[
            "Élément",
            keep.username,
            absorbed.username,
            "Après fusion",
          ]}
          data={keys.map((key) => [
            MEMBER_MERGE_LABELS[key],
            String(before.keep[key]),
            String(before.absorbed[key]),
            <strong key="after">{after[key]}</strong>,
          ])}
        />
      ) : (
        <p>Aucune des deux fiches n&apos;a de rattachement.</p>
      )}
    </div>
  );
}

function MergedPreview({
  preview,
  choices,
}: {
  preview: MemberMergeResult;
  choices: MemberMergeChoices;
}) {
  const { keep, absorbed, missions, teams } = preview;
  const merged = mergedMemberProfile(keep.profile, absorbed.profile, choices);
  const isFromAbsorbed = (field: MemberMergeField) =>
    choices[field] === "absorbed" &&
    memberMergeFieldDiffers(keep.profile, absorbed.profile, field);
  const cardFromAbsorbed = CARD_FIELDS.filter(isFromAbsorbed);
  const now = new Date();

  return (
    <div className={fr.cx("fr-mt-6w")}>
      <h2 className={fr.cx("fr-h4", "fr-mb-1v")}>
        Aperçu de la fiche après fusion
      </h2>
      <p className={fr.cx("fr-text--sm")}>
        Ce qui vient de la fiche absorbée porte la mention
        <FromAbsorbed username={absorbed.username} />
      </p>
      <div
        className={fr.cx("fr-p-3w")}
        style={{
          border: `1px solid ${fr.colors.decisions.border.default.grey.default}`,
        }}
      >
        <h3 className={fr.cx("fr-mb-0")}>
          {merged.fullname}
          {isFromAbsorbed("fullname") && (
            <FromAbsorbed username={absorbed.username} />
          )}
        </h3>
        <p className={fr.cx("fr-text--sm", "fr-mb-2w")} style={muted}>
          {keep.username}
        </p>
        <MemberCard
          avatar={merged.photo_url ?? undefined}
          userInfos={{
            fullname: merged.fullname,
            domaine: merged.domaine as memberSchemaType["domaine"],
            role: merged.role,
            competences: merged.competences,
            workplace_insee_code:
              merged.workplace_insee_code ?? merged.osm_city,
            teams,
          }}
        />
        {cardFromAbsorbed.length > 0 && (
          <p className={fr.cx("fr-text--sm", "fr-mt-1w")}>
            Repris de {absorbed.username} :{" "}
            {cardFromAbsorbed
              .map((f) => MEMBER_MERGE_FIELD_LABELS[f])
              .join(", ")}
          </p>
        )}
        {merged.bio && (
          <figure className={fr.cx("fr-quote", "fr-mt-2w", "fr-mb-0")}>
            <blockquote>
              <p style={{ whiteSpace: "pre-line" }}>
                {merged.bio}
                {isFromAbsorbed("bio") && (
                  <FromAbsorbed username={absorbed.username} />
                )}
              </p>
            </blockquote>
          </figure>
        )}

        <h4 className={fr.cx("fr-h6", "fr-mt-4w")}>Contact et infos</h4>
        <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
          {DETAIL_FIELDS.map((field) => (
            <div key={field} className={fr.cx("fr-col-12", "fr-col-md-6")}>
              <div className={fr.cx("fr-text--sm", "fr-mb-0")} style={muted}>
                {MEMBER_MERGE_FIELD_LABELS[field]}
              </div>
              <div style={{ overflowWrap: "anywhere" }}>
                {memberMergeFieldText(merged, field) ?? "—"}
                {isFromAbsorbed(field) && (
                  <FromAbsorbed username={absorbed.username} />
                )}
              </div>
            </div>
          ))}
        </div>

        <h4 className={fr.cx("fr-h6", "fr-mt-4w")}>Missions</h4>
        {missions.length ? (
          <ul className={fr.cx("fr-raw-list")}>
            {missions.map((mission) => {
              const current = !mission.end || isAfter(mission.end, now);
              return (
                <li
                  key={mission.uuid}
                  className={fr.cx("fr-p-2w", "fr-mb-1w")}
                  style={{
                    border: `1px solid ${fr.colors.decisions.border.default.grey.default}`,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "0.5rem 1rem",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <div>
                    <strong>
                      {mission.startups.join(", ") || "Mission sans produit"}
                    </strong>
                    {mission.from_absorbed && (
                      <FromAbsorbed username={absorbed.username} />
                    )}
                    <div className={fr.cx("fr-text--sm", "fr-mb-0")}>
                      {formatDate(mission.start)} →{" "}
                      {mission.end ? formatDate(mission.end) : "sans fin"}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: "0.5rem" }}>
                    {mission.is_hidden && (
                      <Badge small noIcon as="span">
                        Masquée
                      </Badge>
                    )}
                    <Badge
                      small
                      noIcon
                      as="span"
                      severity={current ? "success" : undefined}
                    >
                      {current ? "En cours" : "Terminée"}
                    </Badge>
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p>Aucune mission.</p>
        )}
        {teams.some((team) => team.from_absorbed) && (
          <p className={fr.cx("fr-text--sm", "fr-mb-0")}>
            Équipes reprises de {absorbed.username} :{" "}
            {teams
              .filter((team) => team.from_absorbed)
              .map((team) => team.name)
              .join(", ")}
          </p>
        )}
      </div>
    </div>
  );
}

/** Adresse principale que la fusion ne retient pas, s'il y en a une. */
function droppedPrimaryEmail(
  preview: MemberMergeResult,
  choices: MemberMergeChoices,
) {
  const kept =
    choices.primary_email === "absorbed" ? preview.absorbed : preview.keep;
  const dropped = kept === preview.keep ? preview.absorbed : preview.keep;
  return dropped.primary_email && dropped.primary_email !== kept.primary_email
    ? dropped.primary_email
    : null;
}

export function MemberMergeForm({ members }: { members: MemberOption[] }) {
  // Deux homonymes ne se distinguent que par leur username : on l'affiche.
  const options = members.map((m) => ({
    uuid: m.uuid,
    username: m.username,
    fullname: `${m.fullname} — ${m.username}`,
  }));
  const [keepUuid, setKeepUuid] = useState<string>();
  const [absorbedUuid, setAbsorbedUuid] = useState<string>();
  const [preview, setPreview] = useState<MemberMergeResult>();
  const [choices, setChoices] = useState<MemberMergeChoices>({});
  const [done, setDone] = useState<{
    result: MergeDone;
    droppedEmail: string | null;
  }>();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  // Les sélecteurs ne sont pas contrôlés : on les remonte après une inversion
  // pour qu'ils affichent la nouvelle répartition.
  const [swapCount, setSwapCount] = useState(0);
  const optionFor = (uuid?: string) => {
    const option = options.find((o) => o.uuid === uuid);
    return option ? { value: option.uuid, label: option.fullname } : undefined;
  };

  const resetPreview = () => {
    setPreview(undefined);
    setConfirmed(false);
    setError(undefined);
  };

  const loadPreview = async (keep: string, absorbed: string) => {
    setPending(true);
    resetPreview();
    const res = await safePreviewMemberMerge({
      keepUuid: keep,
      absorbedUuid: absorbed,
    });
    setPending(false);
    if (res.success) {
      setPreview(res.data);
      setChoices(
        defaultMemberMergeChoices(
          res.data.keep.profile,
          res.data.absorbed.profile,
        ),
      );
    } else setError(res.message);
  };

  const swap = () => {
    if (!keepUuid || !absorbedUuid) return;
    setKeepUuid(absorbedUuid);
    setAbsorbedUuid(keepUuid);
    setSwapCount((n) => n + 1);
    loadPreview(absorbedUuid, keepUuid);
  };

  const merge = async () => {
    if (!preview) return;
    setPending(true);
    setError(undefined);
    const res = await safeMergeMembers({
      keepUuid: preview.keep.uuid,
      absorbedUuid: preview.absorbed.uuid,
      choices,
    });
    setPending(false);
    if (res.success) {
      setDone({
        result: res.data,
        droppedEmail: droppedPrimaryEmail(preview, choices),
      });
      setPreview(undefined);
    } else setError(res.message);
  };

  if (done) {
    const { result, droppedEmail } = done;
    return (
      <Alert
        severity="success"
        title={`La fiche ${result.absorbed.username} a été fusionnée dans ${result.keep.username}`}
        description={
          <>
            <p>
              <a
                href={routes.communityMember({
                  username: result.keep.username,
                })}
              >
                Ouvrir la fiche de {result.keep.username}
              </a>
            </p>
            {result.photoCopyFailed && (
              <p>
                La photo de {result.absorbed.username} n&apos;a pas pu être
                reprise : à remettre à la main sur la fiche.
              </p>
            )}
            <p>À faire à la main si besoin :</p>
            <ul>
              {droppedEmail && (
                <li>
                  la boîte mail {droppedEmail}, non retenue, qui n&apos;a pas
                  été touchée ;
                </li>
              )}
              <li>
                la fiche auteur {result.absorbed.username} sur beta.gouv.fr, que
                l&apos;export ne supprime pas.
              </li>
            </ul>
          </>
        }
      />
    );
  }

  const droppedEmail = preview ? droppedPrimaryEmail(preview, choices) : null;

  return (
    <div>
      <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
        <div className={fr.cx("fr-col-12", "fr-col-md-6")}>
          <MemberSelect
            key={`keep-${swapCount}`}
            id="merge-keep"
            label="Fiche à garder"
            hint="En général celle qui a la mission en cours. Son identifiant est conservé."
            members={options}
            valueKey="uuid"
            defaultValue={optionFor(keepUuid)}
            onChange={(value: any) => {
              setKeepUuid(value?.value);
              resetPreview();
            }}
          />
        </div>
        <div className={fr.cx("fr-col-12", "fr-col-md-6")}>
          <MemberSelect
            key={`absorbed-${swapCount}`}
            id="merge-absorbed"
            label="Fiche à absorber"
            hint="Elle sera supprimée après la fusion."
            members={options}
            valueKey="uuid"
            defaultValue={optionFor(absorbedUuid)}
            onChange={(value: any) => {
              setAbsorbedUuid(value?.value);
              resetPreview();
            }}
          />
        </div>
      </div>

      {!preview && (
        <Button
          className={fr.cx("fr-mt-2w")}
          disabled={!keepUuid || !absorbedUuid || pending}
          onClick={() =>
            keepUuid && absorbedUuid && loadPreview(keepUuid, absorbedUuid)
          }
        >
          Voir ce qui va être fusionné
        </Button>
      )}

      {preview && (
        <Button
          className={fr.cx("fr-mt-2w")}
          priority="secondary"
          size="small"
          iconId="ri-arrow-left-right-line"
          onClick={swap}
          disabled={pending}
        >
          Inverser les deux fiches
        </Button>
      )}

      {error && (
        <Alert
          className={fr.cx("fr-mt-3w")}
          severity="error"
          small
          description={error}
        />
      )}

      {preview && (
        <>
          <FieldsComparison
            preview={preview}
            choices={choices}
            setChoices={setChoices}
          />
          <AttachmentsTable preview={preview} />
          <MergedPreview preview={preview} choices={choices} />

          <div
            className={fr.cx("fr-mt-6w", "fr-pt-4w")}
            style={{
              borderTop: `1px solid ${fr.colors.decisions.border.default.grey.default}`,
            }}
          >
            <Alert
              severity="warning"
              small
              className={fr.cx("fr-mb-3w")}
              description={
                <>
                  La suppression de {preview.absorbed.username} est définitive.
                  Hors fusion, à faire à la main après :{" "}
                  {droppedEmail
                    ? `la boîte mail ${droppedEmail}, non retenue, n'est ni supprimée ni redirigée ; `
                    : ""}
                  la fiche auteur {preview.absorbed.username} sur beta.gouv.fr.
                </>
              }
            />
            <Checkbox
              options={[
                {
                  label: `Je confirme que ${preview.keep.username} et ${preview.absorbed.username} sont la même personne`,
                  nativeInputProps: {
                    checked: confirmed,
                    onChange: (e) => setConfirmed(e.target.checked),
                  },
                },
              ]}
            />
            <Button
              className={fr.cx("fr-mt-2w")}
              onClick={merge}
              disabled={!confirmed || pending}
            >
              Fusionner et supprimer {preview.absorbed.username}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
