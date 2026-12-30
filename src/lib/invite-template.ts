export type InviteTemplate = { subject: string; body: string };

export const defaultInviteTemplate: InviteTemplate = {
  subject: "Convite para {{comunidade}}",
  body: "Olá!\n\n{{administrador}} convidou você para participar de **{{comunidade}}** no Juntaê.\n\nEntre no grupo e cadastre seus turnos e folgas em **Escalas** para ajudar a escolher as melhores datas.",
};

export function renderInviteTemplate(template: InviteTemplate, community: string, admin: string) {
  const expand = (text: string) =>
    text.replace(/\{\{(comunidade|administrador)\}\}/g, (_, key) =>
      (key === "comunidade" ? community : admin).replace(/[\u0000-\u001f\u007f]/g, " "),
    );
  return { subject: expand(template.subject).slice(0, 200), body: expand(template.body) };
}
