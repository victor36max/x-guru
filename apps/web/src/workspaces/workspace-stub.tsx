import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRightIcon } from "../components/icons";
import { BTN_PORCELAIN_SECONDARY, BTN_PRIMARY, PORCELAIN_CARD } from "../components/ui-styles";
import { fetchProfile, fetchToday, queryKeys } from "../lib/api-client";
import { formatStageLabel } from "../lib/formatters";

export interface WorkspaceStubProps {
  readonly title: string;
  readonly lineDotClass: string;
  readonly description: string;
  readonly capabilities: readonly string[];
  readonly nextStepHint: string;
}

interface StubBodyProps extends Omit<WorkspaceStubProps, "title"> {
  readonly dayNumber: number;
}

function StubBody(props: StubBodyProps) {
  return (
    <section className={PORCELAIN_CARD}>
      <div className="border-b border-[#cbd5e1] px-5 py-4">
        <h2 className="text-[15px] font-bold text-[#0f172a]">Workspace Ready for Your Loop</h2>
        <p className="mt-1 max-w-[70ch] text-[14px] leading-[1.55] text-[#475569]">
          {props.description}
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-[12px] font-semibold tracking-[0.04em] text-[#475569] uppercase">
            Playbook Capabilities Mapped Here
          </h3>
          <ul className="space-y-2 text-[14px] text-[#0f172a]">
            {props.capabilities.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <span
                  aria-hidden="true"
                  className={`mt-2 h-2 w-2 shrink-0 rounded-full ${props.lineDotClass}`}
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex flex-col justify-between rounded-[6px] border border-[#cbd5e1] bg-white p-4">
          <div className="space-y-1.5">
            <h3 className="text-[13px] font-bold text-[#0f172a]">
              Current Focus (Day {String(props.dayNumber)})
            </h3>
            <p className="text-[13px] leading-[1.55] text-[#475569]">{props.nextStepHint}</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link className={BTN_PRIMARY} to="/calibration">
              <span>Day-Zero Calibration</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
            <Link className={BTN_PORCELAIN_SECONDARY} to="/">
              Back to Today
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function WorkspaceStub(props: WorkspaceStubProps) {
  const profileQuery = useQuery({
    queryKey: queryKeys.profile,
    queryFn: fetchProfile,
    staleTime: 30_000,
  });
  const todayQuery = useQuery({
    queryKey: queryKeys.today,
    queryFn: fetchToday,
    staleTime: 30_000,
  });
  const stageLabel = formatStageLabel(profileQuery.data?.profile.currentStage ?? "pre_1k");
  const dayNumber = todayQuery.data?.questSummary.nextDay?.day ?? 1;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span aria-hidden="true" className={`h-3 w-3 rounded-full ${props.lineDotClass}`} />
          <h1 className="text-[22px] font-bold leading-[1.25] tracking-[-0.015em] text-[#f8fafc]">
            {props.title}
          </h1>
        </div>
        <span className="tnum rounded-full border border-[#24345e] bg-[#111b3e] px-3 py-1 text-[12px] font-semibold text-[#dbe4f5]">
          {stageLabel} · Day {String(dayNumber)}
        </span>
      </div>
      <StubBody
        capabilities={props.capabilities}
        dayNumber={dayNumber}
        description={props.description}
        lineDotClass={props.lineDotClass}
        nextStepHint={props.nextStepHint}
      />
    </div>
  );
}
