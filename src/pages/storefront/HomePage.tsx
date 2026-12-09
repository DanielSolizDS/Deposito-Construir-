import {
  ArrowUpRight,
  Calculator,
  ClipboardList,
  MapPin,
  ShoppingBag,
} from "lucide-react";
import type { Banner, Brand, Category } from "../../types.ts";
import { BRAND_BANNER_IMAGE } from "../../components/BrandMark.tsx";

const paths = [
  {
    title: "Entrar na loja",
    description:
      "Escolha os materiais e faça seu pedido.",
    path: "/catalogo",
    icon: ShoppingBag,
    label: "Ver produtos",
  },
  {
    title: "Solicitar orçamento",
    description:
      "Envie a lista da sua obra para receber os preços.",
    path: "/orcamento",
    icon: ClipboardList,
    label: "Montar orçamento",
  },
  {
    title: "Calcular materiais",
    description: "Descubra quanto material você precisa.",
    path: "/calculadoras",
    icon: Calculator,
    label: "Abrir calculadoras",
  },
  {
    title: "Atendimento e loja física",
    description: "Veja como falar com a loja e retirar seu pedido.",
    path: "/contato",
    icon: MapPin,
    label: "Ver atendimento",
  },
];

export function HomePage({
  onNavigate,
}: {
  categories: Category[];
  brands: Brand[];
  banners: Banner[];
  onNavigate: (path: string) => void;
}) {
  return (
    <div className="home-hub">
      <section className="home-intro" aria-labelledby="home-title">
        <div className="home-copy">
          <p className="home-eyebrow">
            DEPÓSITO CONSTRUIR / DA FUNDAÇÃO AO ACABAMENTO
          </p>
          <h1 id="home-title">
            <span>SUA OBRA,</span>
            <br />
            nossa solução.
          </h1>
          <p>
            O que sua obra precisa começa aqui. Escolha como podemos ajudar.
          </p>
        </div>
        <div className="home-brand-panel" aria-hidden="true">
          <img
            src={BRAND_BANNER_IMAGE}
            alt=""
            fetchPriority="high"
            width="640"
            height="360"
          />
          <span>PLANEJAR. CONSTRUIR. TRANSFORMAR.</span>
        </div>
      </section>
      <nav className="home-paths" aria-label="O que você deseja fazer?">
        {paths.map(({ title, description, path, icon: Icon, label }, index) => (
          <a
            key={path}
            href={path}
            onClick={(event) => {
              if (
                event.button === 0 &&
                !event.ctrlKey &&
                !event.metaKey &&
                !event.shiftKey &&
                !event.altKey
              ) {
                event.preventDefault();
                onNavigate(path);
              }
            }}
            className="home-path"
          >
            <div className="home-path-top">
              <Icon size={25} aria-hidden="true" />
              <span>0{index + 1}</span>
            </div>
            <h2>{title}</h2>
            <p>{description}</p>
            <span className="home-path-action">
              {label}
              <ArrowUpRight size={17} aria-hidden="true" />
            </span>
          </a>
        ))}
      </nav>
    </div>
  );
}
