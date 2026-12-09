import type { IArticleInput, IArticleResource } from "@juveco/shared/articles";
import { toast } from "sonner";

import { useRequest } from "@/common/hooks/use-request";
import { createArticleRequest, updateArticleRequest } from "@/modules/contributions/services/contribution.service";

/** Crea un artículo o, si viene `article`, lo corrige. */
export const useSaveArticle = () => {
  const { loading, handleRequest } = useRequest<IArticleResource>();

  const handler = (payload: IArticleInput, article?: IArticleResource) =>
    handleRequest(async () => {
      const saved = article ? await updateArticleRequest(article.id, payload) : await createArticleRequest(payload);
      toast.success(`Artículo «${saved.name}» ${article ? "actualizado" : "creado"}`);
      return saved;
    });

  return { loading, handler };
};
