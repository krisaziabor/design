'use client';

import { useState, useEffect, useCallback } from 'react';
import { clientPublic } from '@/sanity/lib/client-public';
import { createClient } from 'next-sanity';
import { apiVersion, dataset, projectId } from '@/sanity/lib/api';
import cleanUrl from '@/app/components/cleanUrl';

const clientNoCdn = createClient({
  projectId,
  dataset,
  apiVersion,
  useCdn: false,
  perspective: 'published',
});

export type SelectedFilter = {
  type: 'all' | 'category' | 'subcategory' | 'project';
  id?: string;
};

export function useElementDetail(
  elementId: string | null,
  selectedFilter: SelectedFilter
) {
  const [element, setElement] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [filteredElements, setFilteredElements] = useState<any[]>([]);
  const [filteredLoading, setFilteredLoading] = useState(true);
  const [filterLabel, setFilterLabel] = useState<string | null>(null);
  const [similarElements, setSimilarElements] = useState<any[]>([]);
  const [similarLoading, setSimilarLoading] = useState(false);

  const fetchElement = useCallback(async () => {
    if (!elementId) {
      setElement(null);
      return;
    }
    setLoading(true);
    const data = await clientNoCdn.fetch(
      '*[_type == "elements" && _id == $id]{_id, eagleId, fileType, fileName, file{..., asset, "assetOriginalFilename": asset->originalFilename}, url, mainCategory, subCategories, thumbnail, dateAdded, colors, caption, comments[]{_key, _type, text, dateAdded, dateEdited, parentElement}, connectedProjects[]->}[0]',
      { id: elementId }
    );
    setElement(data);
    setLoading(false);
  }, [elementId]);

  useEffect(() => {
    fetchElement();
  }, [fetchElement]);

  useEffect(() => {
    if (!selectedFilter.id || selectedFilter.type === 'all') {
      setFilterLabel(null);
      return;
    }
    const type =
      selectedFilter.type === 'category'
        ? 'category'
        : selectedFilter.type === 'subcategory'
          ? 'subcategory'
          : 'project';
    clientPublic
      .fetch(`*[_type == "${type}" && _id == $id][0].name`, { id: selectedFilter.id })
      .then((name: string | null) => setFilterLabel(name || null))
      .catch(() => setFilterLabel(null));
  }, [selectedFilter.id, selectedFilter.type]);

  useEffect(() => {
    async function fetchSimilar() {
      if (!element || !element.url) {
        setSimilarElements([]);
        return;
      }
      setSimilarLoading(true);
      const domain = cleanUrl(element.url);
      const all = await clientPublic.fetch(
        '*[_type == "elements" && defined(url)]{_id, eagleId, fileType, fileName, file, url, mainCategory, subCategories, thumbnail, dateAdded}'
      );
      const similar = (all || []).filter(
        (el: any) => el._id !== element._id && el.url && cleanUrl(el.url) === domain
      );
      setSimilarElements(similar);
      setSimilarLoading(false);
    }
    fetchSimilar();
  }, [element]);

  useEffect(() => {
    async function fetchFiltered() {
      setFilteredLoading(true);
      const all = await clientNoCdn.fetch(
        '*[_type == "elements"]{_id, dateAdded, mainCategory, subCategories, connectedProjects}'
      );
      let filtered = all;
      if (selectedFilter.type === 'category' && selectedFilter.id) {
        filtered = all.filter((el: any) => el.mainCategory?._ref === selectedFilter.id);
      } else if (selectedFilter.type === 'subcategory' && selectedFilter.id) {
        filtered = all.filter(
          (el: any) =>
            Array.isArray(el.subCategories) &&
            el.subCategories.some((sub: any) => sub?._ref === selectedFilter.id)
        );
      } else if (selectedFilter.type === 'project' && selectedFilter.id) {
        filtered = all.filter(
          (el: any) =>
            Array.isArray(el.connectedProjects) &&
            el.connectedProjects.some(
              (proj: any) => (proj?._id || proj?._ref) === selectedFilter.id
            )
        );
      }
      filtered = filtered.sort(
        (a: any, b: any) => new Date(b.dateAdded).getTime() - new Date(a.dateAdded).getTime()
      );
      setFilteredElements(filtered);
      setFilteredLoading(false);
    }
    fetchFiltered();
  }, [
    selectedFilter.type,
    selectedFilter.id,
  ]);

  return {
    element,
    loading,
    filteredElements,
    filteredLoading,
    filterLabel,
    similarElements,
    similarLoading,
    fetchElement,
  };
}
