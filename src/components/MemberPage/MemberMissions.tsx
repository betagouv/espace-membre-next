import { routes } from "@/lib/routes";
import { fr } from "@codegouvfr/react-dsfr/fr";
import Badge from "@codegouvfr/react-dsfr/Badge";
import Table from "@codegouvfr/react-dsfr/Table";
import Tag from "@codegouvfr/react-dsfr/Tag";
import { format } from "date-fns";
import { fr as frLocale } from "date-fns/locale/fr";

import { MemberPageProps } from "./MemberPage";


export const MemberMissions = ({
  startups,
  userInfos,
}: {
  startups: MemberPageProps["startups"];
  userInfos: MemberPageProps["userInfos"];
}) => {
  const missions = userInfos.missions.flatMap((m) =>
    m.startups?.length
      ? m.startups.map((s) => {
          const startup = startups.find((s2) => s2.uuid === s);
          return {
            start: m.start,
            end: m.end,
            isHidden: !!m.is_hidden,
            uuid: s,
            name: startup?.name,
            url: startup?.uuid
              ? routes["startupDetails"]({
                  startupId: startup.uuid,
                })
              : "#",
          };
        })
      : [
          {
            start: m.start,
            end: m.end,
            isHidden: !!m.is_hidden,
            uuid: "",
            name: userInfos.teams?.length
              ? userInfos.teams.map((t) => `${t.ghid}`).join(",")
              : userInfos.role,
            url:
              (userInfos.teams?.length &&
                routes["teamDetails"]({
                  teamId: userInfos.teams[0].uuid,
                })) ||
              "#",
          },
        ],
  );

  return (
    (missions.length && (
      <Table
        className="tbl-missions"
        fixed
        headers={["Startup", "Début", "Fin"]}
        data={missions.map((mission) => [
          mission ? (
            <>
              <Tag
                key="startup"
                className={fr.cx("fr-mr-1v")}
                linkProps={{
                  href: mission.url,
                }}
              >
                {mission.name || "inconnue"}
              </Tag>
              {mission.isHidden && (
                <Badge small noIcon severity="info">
                  Masquée
                </Badge>
              )}
            </>
          ) : (
            "-"
          ),
          (mission.start &&
            format(mission.start, "dd/MM/yyyy", {
              locale: frLocale,
            })) ||
            "-",
          (mission.end &&
            format(mission.end, "dd/MM/yyyy", {
              locale: frLocale,
            })) ||
            "-",
        ])}
      ></Table>
    )) || <>Aucune information trouvée sur les missions 😰</>
  );
};
