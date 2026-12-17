import * as React from "react";
import type {
  ISitesWidget,
  ITeamWidget,
  IWeatherWidget,
  IWidget,
  IWeatherCondition,
} from "@uikit/shell-api/contracts";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CloudFogIcon,
  CloudIcon,
  CloudLightningIcon,
  CloudRainIcon,
  CloudSunIcon,
  ExternalLinkIcon,
  GlobeIcon,
  MapPinIcon,
  MoonStarIcon,
  SnowflakeIcon,
  SunIcon,
  UsersIcon,
  WindIcon,
  type LucideIcon,
} from "lucide-react";
import { Avatar } from "../ui/avatar";

const WEATHER_ICONS: Record<IWeatherCondition, LucideIcon> = {
  sunny: SunIcon,
  "clear-night": MoonStarIcon,
  "partly-cloudy": CloudSunIcon,
  cloudy: CloudIcon,
  rain: CloudRainIcon,
  storm: CloudLightningIcon,
  snow: SnowflakeIcon,
  fog: CloudFogIcon,
  windy: WindIcon,
};

const WEATHER_LABELS: Record<IWeatherCondition, string> = {
  sunny: "Sunny",
  "clear-night": "Clear night",
  "partly-cloudy": "Partly cloudy",
  cloudy: "Cloudy",
  rain: "Rain",
  storm: "Thunderstorms",
  snow: "Snow",
  fog: "Fog",
  windy: "Windy",
};

const formatTemp = (value: number) =>
  Number.isInteger(value) ? String(value) : value.toFixed(1);

function WeatherWidget({ widget }: { widget: IWeatherWidget }) {
  const Icon = WEATHER_ICONS[widget.condition];
  const label = WEATHER_LABELS[widget.condition];
  return (
    <section
      className="shell-widget shell-weather"
      data-condition={widget.condition}
      aria-label={`Weather in ${widget.location}: ${formatTemp(widget.temperature)} degrees ${widget.unit}, ${label}`}
    >
      <div className="shell-weather-main">
        <span className="shell-weather-symbol" aria-hidden="true">
          <Icon size={46} strokeWidth={1.7} />
        </span>
        <div className="shell-weather-temp">
          {formatTemp(widget.temperature)}
          <span>°{widget.unit}</span>
        </div>
        <div className="shell-weather-copy">
          <span className="shell-weather-location">
            <MapPinIcon size={14} aria-hidden="true" />
            {widget.location}
          </span>
          <strong>{label}</strong>
          {widget.summary ? <p>{widget.summary}</p> : null}
        </div>
      </div>
      {widget.high !== undefined || widget.low !== undefined ? (
        <div className="shell-weather-range">
          {widget.high !== undefined ? (
            <span>
              <ArrowUpIcon size={13} aria-hidden="true" />
              High {formatTemp(widget.high)}°
            </span>
          ) : null}
          {widget.low !== undefined ? (
            <span>
              <ArrowDownIcon size={13} aria-hidden="true" />
              Low {formatTemp(widget.low)}°
            </span>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

const STATUS_LABELS: Record<string, string> = {
  online: "Online",
  away: "Away",
  busy: "Busy",
  offline: "Offline",
};

function TeamStatusShape({ status }: { status: string }) {
  return (
    <span
      className="shell-team-status-shape"
      data-status={status}
      aria-label={STATUS_LABELS[status] ?? status}
      title={STATUS_LABELS[status] ?? status}
    />
  );
}

function TeamMemberCard({
  member,
}: {
  member: ITeamWidget["members"][number];
}) {
  return (
    <article className="shell-team-member" data-status={member.status}>
      <span className="shell-team-avatar-wrap">
        <Avatar name={member.name} picture={member.picture} />
        <span className="shell-team-status-dot" data-status={member.status}>
          <TeamStatusShape status={member.status} />
        </span>
      </span>
      <span className="shell-team-member-copy">
        <strong>{member.name}</strong>
        {member.role ? <span>{member.role}</span> : null}
      </span>
    </article>
  );
}

function TeamWidget({ widget }: { widget: ITeamWidget }) {
  const statuses = new Set(widget.members.map(member => member.status));
  return (
    <section
      className="shell-widget shell-team-widget"
      aria-label={widget.title ?? "Workspace team"}
    >
      <header className="shell-widget-head">
        <span className="shell-widget-glyph" aria-hidden="true">
          <UsersIcon size={18} />
        </span>
        <div className="shell-widget-copy">
          <strong>{widget.title ?? "Workspace team"}</strong>
          <span>{widget.subtitle ?? `${widget.members.length} people`}</span>
        </div>
      </header>
      <div className="shell-team-grid">
        {widget.members.map((member, index) => (
          <TeamMemberCard key={`${member.name}-${index}`} member={member} />
        ))}
      </div>
      <div className="shell-team-legend">
        {["online", "away", "busy", "offline"]
          .filter(status =>
            statuses.has(status as ITeamWidget["members"][number]["status"]),
          )
          .map(status => (
            <span key={status} className="shell-team-legend-item">
              <TeamStatusShape status={status} />
              {STATUS_LABELS[status]}
            </span>
          ))}
      </div>
    </section>
  );
}

const siteHost = (url: string) => {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
};

function SitesWidget({ widget }: { widget: ISitesWidget }) {
  return (
    <section
      className="shell-widget shell-sites-widget"
      aria-label={widget.title ?? "Live sites"}
    >
      <header className="shell-widget-head">
        <span className="shell-widget-glyph" aria-hidden="true">
          <GlobeIcon size={18} />
        </span>
        <div className="shell-widget-copy">
          <strong>{widget.title ?? "Live sites"}</strong>
          <span>{widget.subtitle ?? `${widget.sites.length} published`}</span>
        </div>
      </header>
      <div className="shell-sites-list">
        {widget.sites.map(site => (
          <a
            key={site.url}
            className="shell-site-widget-row"
            href={site.url}
            target="_blank"
            rel="noreferrer"
          >
            <span
              className="shell-site-widget-status"
              data-status={site.status}
              aria-hidden="true"
            />
            <span className="shell-site-widget-copy">
              <strong>{site.title}</strong>
              <span>{siteHost(site.url)}</span>
            </span>
            <ExternalLinkIcon size={14} aria-hidden="true" />
          </a>
        ))}
      </div>
    </section>
  );
}

export function WidgetView({ widget }: { widget: IWidget }) {
  if (widget.kind === "weather") return <WeatherWidget widget={widget} />;
  if (widget.kind === "team") return <TeamWidget widget={widget} />;
  return <SitesWidget widget={widget} />;
}
