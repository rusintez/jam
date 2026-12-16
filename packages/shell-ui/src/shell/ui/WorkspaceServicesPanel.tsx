import * as React from "react";
import type { IWorkspaceService } from "@uikit/shell-api/contracts";
import { ExternalLinkIcon, NetworkIcon } from "lucide-react";

function ServiceRow({ service }: { service: IWorkspaceService }) {
  return (
    <tr>
      <td>
        <span className="shell-service-name">
          <strong>{service.name}</strong>
          <span>{service.process}</span>
        </span>
      </td>
      <td>
        <code>{service.hostname}</code>
      </td>
      <td>{service.port ?? "—"}</td>
      <td>
        <code>{service.path}</code>
      </td>
      <td>
        <span className="shell-pill" data-status={service.status}>
          {service.status}
        </span>
      </td>
      <td>
        {service.url ? (
          <a
            className="shell-service-link"
            href={service.url}
            target="_blank"
            rel="noreferrer"
          >
            Open
            <ExternalLinkIcon size={12} aria-hidden="true" />
          </a>
        ) : (
          <span className="shell-muted">Local only</span>
        )}
      </td>
    </tr>
  );
}

export function WorkspaceServicesPanel({
  services,
}: {
  services: readonly IWorkspaceService[];
}) {
  return (
    <section className="shell-workspace-panel">
      <div className="shell-workspace-panel-head">
        <h2>
          <NetworkIcon size={15} aria-hidden="true" />
          Open ports &amp; services
        </h2>
        <span>{services.length}</span>
      </div>
      {services.length === 0 ? (
        <p className="shell-library-empty">No listening services detected.</p>
      ) : (
        <div className="shell-services-table-wrap">
          <table className="shell-services-table">
            <thead>
              <tr>
                <th>Service</th>
                <th>Hostname</th>
                <th>Port</th>
                <th>Path</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {services.map(service => (
                <ServiceRow
                  key={`${service.name}-${service.port ?? "none"}`}
                  service={service}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
