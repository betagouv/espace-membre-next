import React from "react";

import { fr } from "@codegouvfr/react-dsfr";
import { Button } from "@codegouvfr/react-dsfr/Button";
import Checkbox from "@codegouvfr/react-dsfr/Checkbox";
import { Input } from "@codegouvfr/react-dsfr/Input";
import { Select } from "@codegouvfr/react-dsfr/Select";
import { addMonths } from "date-fns/addMonths";
import { useFieldArray, useWatch } from "react-hook-form";

import SESelect from "../SESelect";
import { userStatusOptions } from "@/lib/frontConfig";
import { Option } from "@/models/misc";
import {
  Status,
  missionSchemaShape,
  missionSchemaType,
} from "@/models/mission";

export const Mission = ({
  index,
  register,
  control,
  setValue,
  trigger,
  mission,
  missionsRemove,
  startupOptions,
  errors,
  isMulti,
  labels = {},
  missionArrayKey = "missions",
  canHide = false,
}: {
  index: number;
  register: any;
  control: any;
  setValue: any;
  trigger: any;
  mission?: Record<string, any>;
  missionsRemove: any;
  startupOptions: Option[];
  errors: any;
  isMulti: boolean;
  labels?: {
    employer?: string;
    status?: string;
    start?: string;
    end?: string;
  };
  missionArrayKey?: string;
  /** Affiche la case « Masquer cette mission » (fiche complete uniquement). */
  canHide?: boolean;
}) => {
  const missionErrors = errors;
  const defaultState = (field) => ({
    state:
      missionErrors && missionErrors[field]
        ? ("error" as const)
        : ("default" as const),
    stateRelatedMessage: missionErrors && missionErrors[field]?.message,
  });
  const startDateValue = useWatch({
    control,
    name: `${missionArrayKey}.${index}.start`,
  });
  // Convertir la valeur de date en format de chaîne requis par l'input de type date
  const startDateString = startDateValue
    ? new Date(startDateValue).toISOString().substring(0, 10)
    : "";

  const endDateValue = useWatch({
    control,
    name: `${missionArrayKey}.${index}.end`,
  });

  const endDateString = endDateValue
    ? new Date(endDateValue).toISOString().substring(0, 10)
    : "";

  const onMissionAutoEndClick = () => {
    const startDate = new Date();
    const endDate = addMonths(startDate, 3);

    setValue(`${missionArrayKey}.${index}.end`, endDate, {
      shouldValidate: true,
      shouldDirty: true,
    });
  };

  return (
    <div key={index} className={fr.cx("fr-mb-6w")}>
      {!!isMulti && (
        <div className={fr.cx("fr-text--heavy")}>
          Mission {index + 1}
          {index > 0 && (
            <button
              className={fr.cx("fr-icon-delete-bin-line")}
              style={{
                cursor: "pointer",
                float: "right",
              }}
              onClick={() => missionsRemove(index)}
              title={`Supprimer la mission ${index + 1}`}
            />
          )}
          <hr className={fr.cx("fr-mt-1w")} />
        </div>
      )}
      <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
        <div className={fr.cx("fr-col-12")}>
          <div
            style={{
              display: "inline-block",
              verticalAlign: "top",
            }}
            className={fr.cx("fr-mr-3w")}
          >
            <Input
              label={
                labels.start ||
                missionSchemaShape.start.description + " (obligatoire)"
              }
              hintText="Date de début"
              nativeInputProps={{
                style: { width: 200 },
                placeholder: "JJ/MM/YYYY",
                type: "date",
                ...register(`${missionArrayKey}.${index}.start`),
                value: startDateString,
                onChange: (e) => {
                  const value = e.currentTarget.value;
                  setValue(`${missionArrayKey}.${index}.start`, value, {
                    shouldValidate: true,
                    shouldDirty: true,
                  });
                  trigger(`${missionArrayKey}.${index}.end`);
                },
              }}
              {...defaultState("start")}
            />
          </div>
          <div
            style={{
              display: "inline-block",
              verticalAlign: "top",
            }}
          >
            <Input
              label={
                labels.end ||
                missionSchemaShape.end.description + " (obligatoire)"
              }
              nativeInputProps={{
                style: { width: 200 },
                placeholder: "JJ/MM/YYYY",
                type: "date",
                ...register(`${missionArrayKey}.${index}.end`),
                value: endDateString,
                onBlur: (e) => {
                  const value = e.currentTarget.value;
                  if (value && new Date(value) < new Date()) {
                    const confirmed = confirm(
                      `La date de fin saisie "${new Date(value).toLocaleDateString()}" est antérieure à la date du jour, souhaitez-vous terminer cette mission ?`,
                    );
                    if (confirmed) {
                      setValue(`${missionArrayKey}.${index}.end`, value, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    } else {
                      setValue(
                        `${missionArrayKey}.${index}.end`,
                        mission?.end,
                        {
                          shouldValidate: true,
                          shouldDirty: true,
                        },
                      );
                    }
                  }
                },
              }}
              hintText={
                <div>
                  En cas de doute, mettre{" "}
                  <button
                    className={fr.cx("fr-link", "fr-text--xs")}
                    onClick={onMissionAutoEndClick}
                    type="button"
                    title="Mettre la date de fin à +3 mois"
                  >
                    J+3 mois
                  </button>
                </div>
              }
              {...defaultState("end")}
            />
          </div>
        </div>
      </div>

      <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
        <div className={fr.cx("fr-col-6")}>
          <Input
            label={
              labels.employer ||
              missionSchemaShape.employer.description + " (obligatoire)"
            }
            nativeInputProps={{
              placeholder: "ex: Scopyleft",
              ...register(`${missionArrayKey}.${index}.employer`),
            }}
            {...defaultState("employer")}
          />
        </div>
        <div className={fr.cx("fr-col-6")}>
          <Select
            label={
              labels.status ||
              missionSchemaShape.status.description + " (obligatoire)"
            }
            nativeSelectProps={{
              ...register(`${missionArrayKey}.${index}.status`),
              defaultValue: mission?.status ?? "",
              onChange: (e) => {
                setValue(
                  `${missionArrayKey}.${index}.status`,
                  e.currentTarget.value,
                  {
                    shouldValidate: true,
                    shouldDirty: true,
                  },
                );
                trigger(`${missionArrayKey}.${index}.end`);
              },
            }}
            {...defaultState("status")}
          >
            <option disabled value="" hidden>
              Sélectionner une option
            </option>
            {userStatusOptions.map((option) => (
              <option key={option.key} value={option.key}>
                {option.name}
              </option>
            ))}
          </Select>{" "}
        </div>
      </div>
      <div className={fr.cx("fr-grid-row", "fr-grid-row--gutters")}>
        <div className={fr.cx("fr-col-12")}>
          <SESelect
            defaultValue={startupOptions.filter((s) =>
              mission
                ? mission.startups && mission.startups.includes(s.value)
                : undefined,
            )}
            onChange={(startups: Option[]) => {
              setValue(
                `${missionArrayKey}.${index}.startups`,
                startups.map((startup) => startup.value),
                {
                  shouldValidate: true,
                  shouldDirty: true,
                },
              );
            }}
            isMulti={true}
            placeholder={`Sélectionne un ou plusieurs produits`}
            startups={startupOptions}
            label="Produits concernés par la mission :"
            {...defaultState("startups")}
          />
        </div>
      </div>
      {canHide && (
        <Checkbox
          small
          className={fr.cx("fr-mt-2w")}
          options={[
            {
              label: "Masquer cette mission sur la fiche membre",
              hintText:
                "Seules la personne, les admins et les équipes d'incubateur la verront. Elle reste affichée dans l'équipe du produit et sur beta.gouv.fr.",
              nativeInputProps: {
                ...register(`${missionArrayKey}.${index}.is_hidden`),
              },
            },
          ]}
        />
      )}
    </div>
  );
};

export const MissionsEditor = ({
  control,
  errors,
  register,
  setValue,
  trigger,
  startupOptions,
  missionArrayKey = "missions",
  canHideMissions = false,
}: {
  control: any;
  errors?: Record<string, any>;
  register: any;
  setValue: any;
  trigger: any;
  startupOptions: Option[];
  missionArrayKey?: string;
  canHideMissions?: boolean;
}) => {
  const {
    fields: missionsFields,
    append: missionsAppend,
    remove: missionsRemove,
    update: missionsUpdate,
  } = useFieldArray({
    rules: { minLength: 1 },
    control,
    name: missionArrayKey,
  });

  const addMissionClick = (e) => {
    missionsAppend({
      start: new Date(),
      end: addMonths(new Date(), 3),
      status: Status.independent,
      employer: "",
      startups: [],
    });
  };

  return (
    <div className={fr.cx("fr-mb-3w")}>
      {errors && errors.message && (
        <div className={fr.cx("fr-error-text", "fr-mb-3w")}>
          {errors.message}
        </div>
      )}
      {missionsFields.map((mission, index, all) => (
        <Mission
          isMulti={true}
          key={mission.id}
          index={index}
          trigger={trigger}
          mission={mission as unknown as missionSchemaType}
          control={control}
          register={register}
          setValue={setValue}
          missionArrayKey={missionArrayKey}
          missionsRemove={() => missionsRemove(index)}
          startupOptions={startupOptions}
          errors={errors ? errors[index] : undefined}
          canHide={canHideMissions}
        />
      ))}
      <Button
        iconId="fr-icon-add-circle-line"
        priority="secondary"
        size="small"
        type="button"
        onClick={addMissionClick}
      >
        Ajouter une mission
      </Button>
    </div>
  );
};
