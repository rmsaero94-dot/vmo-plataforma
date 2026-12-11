// Abre (ou cria) o documento da plataforma ligado ao entregável, quando o nome dele tem modelo.
import { useNavigate } from 'react-router';
import { FilePenLine } from 'lucide-react';
import type { Base } from '../../../data/useBase';
import { abrirDocumento } from '../../../data/documentos';
import { useTabela } from '../../../data/store';
import { modeloDoEntregavel, modeloPorId } from '../../../domain/documentos';
import type { Entregavel, Formulario, Projeto } from '../../../domain/types';
import { useSessao } from '../../../session/sessao';
import { avisar } from '../../../ui/componentes';

export function BotaoElaborar({ base, projeto, entregavel, podeEditar }: { base: Base; projeto: Projeto; entregavel: Entregavel; podeEditar: boolean }) {
  const { usuario } = useSessao();
  const navigate = useNavigate();
  const formularios = useTabela<Formulario>('formularios') ?? [];
  const existente = formularios.find((f) => f.entregavelId === entregavel.id);
  const modelo = existente ? modeloPorId(existente.modeloId) : modeloDoEntregavel(entregavel.nome);
  if (!modelo || (!existente && !podeEditar)) return null;
  const abrir = async () => {
    if (!usuario) return;
    try {
      const id = existente?.id ?? (await abrirDocumento(base, projeto, modelo.id, usuario, entregavel));
      navigate(`/projeto/${projeto.id}/documento/${id}`);
    } catch (e) {
      avisar(`Não foi possível abrir: ${(e as Error).message}`);
    }
  };
  return (
    <button className="btn peq" title={`${existente ? 'Abrir' : 'Elaborar'} ${modelo.nome} na plataforma`} onClick={abrir}>
      <FilePenLine size={14} /> {existente ? `Abrir${existente.versao ? ` v${existente.versao}` : ''}` : 'Elaborar'}
    </button>
  );
}
